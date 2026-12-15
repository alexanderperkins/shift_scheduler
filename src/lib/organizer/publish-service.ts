import type { DraftRejectionReason, RejectedAssignment } from "@/lib/domain/draft";
import type { OrgEvent } from "@/lib/domain/event";
import {
  planInvitations,
  removeProposal,
  replaceProposal,
  type ProposalKey,
  type ShiftInvitation,
} from "@/lib/domain/invitation";
import { canManageEvents, type CurrentUser } from "@/lib/domain/permissions";
import type { AvailabilityRepository } from "@/lib/repositories/availability-repository";
import type { DraftRunRepository } from "@/lib/repositories/draft-run-repository";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { InvitationRepository } from "@/lib/repositories/invitation-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";
import type { UserRepository } from "@/lib/repositories/user-repository";
import { listOrgAvailability } from "@/lib/volunteer/availability-service";

/** Everything review, publish, invite and remove need (issue #17), injected so tests can fake it. */
export type PublishDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly users: Pick<UserRepository, "listVolunteerIds">;
  readonly availability: AvailabilityRepository;
  readonly drafts: DraftRunRepository;
  readonly invitations: InvitationRepository;
  readonly now: () => Date;
};

type Denied = { readonly status: "forbidden" } | { readonly status: "not-found" };

const FORBIDDEN = { status: "forbidden" } as const;
const NOT_FOUND = { status: "not-found" } as const;

export type EditDraftResult =
  | { readonly status: "saved" }
  | { readonly status: "rejected"; readonly rejection: DraftRejectionReason }
  | { readonly status: "published" }
  | { readonly status: "no-draft" }
  | Denied;

export type PublishResult =
  | {
      readonly status: "published";
      readonly sent: number;
      readonly rejected: readonly RejectedAssignment[];
    }
  | { readonly status: "already-published" }
  | { readonly status: "no-draft" }
  | Denied;

export type InviteResult =
  | { readonly status: "invited" }
  | { readonly status: "rejected"; readonly rejection: DraftRejectionReason }
  | Denied;

export type RemoveResult =
  | { readonly status: "removed" }
  | { readonly status: "blocked"; readonly reason: "not-assigned" | "shift-started" | "checked-in" }
  | Denied;

export type EventInvitationsResult =
  { readonly status: "ok"; readonly invitations: readonly ShiftInvitation[] } | Denied;

type Authorized = { readonly event: OrgEvent; readonly user: CurrentUser };

function isDenied<T extends object>(value: T | Denied): value is Denied {
  return "status" in value;
}

/** Loads the event and checks, against the org stored on it, that the user may manage it. */
async function authorizeEvent(deps: PublishDeps, eventId: unknown): Promise<Authorized | Denied> {
  if (typeof eventId !== "string") return NOT_FOUND;
  const event = await deps.events.get(eventId);
  if (!event) return NOT_FOUND;
  const { user } = deps;
  return user && canManageEvents(user, event.orgId) ? { event, user } : FORBIDDEN;
}

/** Same, starting from a shift id: the org is the one stored on the shift's event. */
async function authorizeShift(
  deps: PublishDeps,
  shiftId: unknown,
): Promise<(Authorized & { readonly shiftId: string }) | Denied> {
  if (typeof shiftId !== "string") return NOT_FOUND;
  const shift = await deps.shifts.get(shiftId);
  if (!shift) return NOT_FOUND;
  const auth = await authorizeEvent(deps, shift.eventId);
  return isDenied(auth) ? auth : { ...auth, shiftId: shift.id };
}

/** The org's volunteers and their windows, through listOrgAvailability (org-scoped). */
async function orgContext(deps: PublishDeps, orgId: string) {
  const [volunteerIds, windows] = await Promise.all([
    deps.users.listVolunteerIds(orgId),
    listOrgAvailability(deps, orgId),
  ]);
  return { volunteerIds, availability: windows.status === "ok" ? windows.windows : [] };
}

function keyFrom(input: { shiftId?: unknown; volunteerId?: unknown }): ProposalKey | null {
  const { shiftId, volunteerId } = input;
  return typeof shiftId === "string" && typeof volunteerId === "string"
    ? { shiftId, volunteerId }
    : null;
}

/**
 * Removes one proposal from the event's newest draft, or, with `replaceWith`, swaps its volunteer.
 * Every edit re-runs planInvitations on the whole list against today's shifts and invitations;
 * a replacement that fails is refused and nothing is saved. Published drafts can't change.
 */
export async function editDraft(
  deps: PublishDeps,
  input: { eventId: unknown; shiftId: unknown; volunteerId: unknown; replaceWith?: unknown },
): Promise<EditDraftResult> {
  const auth = await authorizeEvent(deps, input.eventId);
  if (isDenied(auth)) return auth;
  const key = keyFrom(input);
  if (!key) return NOT_FOUND;
  const run = await deps.drafts.latestForEvent(auth.event.id);
  if (!run) return { status: "no-draft" };
  if (run.publishedAt) return { status: "published" };
  const exists = run.accepted.some(
    (p) => p.shiftId === key.shiftId && p.volunteerId === key.volunteerId,
  );
  if (!exists) return NOT_FOUND;

  const replaceWith =
    typeof input.replaceWith === "string" && input.replaceWith !== "" ? input.replaceWith : null;
  const edited = replaceWith
    ? replaceProposal(run.accepted, key, replaceWith)
    : removeProposal(run.accepted, key);
  const [shifts, invitations, context] = await Promise.all([
    deps.shifts.listAll(),
    deps.invitations.listPending(),
    orgContext(deps, auth.event.orgId),
  ]);
  const plan = planInvitations({
    eventId: auth.event.id,
    shifts,
    invitations,
    ...context,
    proposed: edited,
    now: deps.now().toISOString(),
  });
  if (replaceWith) {
    const refused = plan.rejected.find(
      (r) => r.shiftId === key.shiftId && r.volunteerId === replaceWith,
    );
    if (refused) return { status: "rejected", rejection: refused.rejection };
  }
  await deps.drafts.saveAccepted(run.id, plan.accepted);
  return { status: "saved" };
}

/**
 * Publishes the event's newest draft: one invitation for every proposal that still passes the
 * checks, the run marked published and the event set to PUBLISHED, in one repository step (a
 * second publish of the same run, even at the same moment, sends nothing). Nobody is assigned until they
 * accept, and nobody already on a shift is touched.
 */
export async function publishDraft(deps: PublishDeps, eventId: unknown): Promise<PublishResult> {
  const auth = await authorizeEvent(deps, eventId);
  if (isDenied(auth)) return auth;
  const run = await deps.drafts.latestForEvent(auth.event.id);
  if (!run) return { status: "no-draft" };
  if (run.publishedAt) return { status: "already-published" };
  const result = await deps.invitations.send({
    eventId: auth.event.id,
    proposed: run.accepted,
    invitedById: auth.user.id,
    now: deps.now().toISOString(),
    ...(await orgContext(deps, auth.event.orgId)),
    publish: { draftRunId: run.id },
  });
  if (result.alreadyPublished) return { status: "already-published" };
  return { status: "published", sent: result.sent.length, rejected: result.rejected };
}

/** An organizer invites one volunteer of the event's org to a shift, with the same checks as publish. */
export async function inviteVolunteer(
  deps: PublishDeps,
  input: { shiftId: unknown; volunteerId: unknown },
): Promise<InviteResult> {
  const auth = await authorizeShift(deps, input.shiftId);
  if (isDenied(auth)) return auth;
  if (typeof input.volunteerId !== "string" || input.volunteerId === "") return NOT_FOUND;
  const result = await deps.invitations.send({
    eventId: auth.event.id,
    proposed: [
      { shiftId: auth.shiftId, volunteerId: input.volunteerId, reason: "Invited by an organizer" },
    ],
    invitedById: auth.user.id,
    now: deps.now().toISOString(),
    ...(await orgContext(deps, auth.event.orgId)),
    publish: null,
  });
  const [refused] = result.rejected;
  return refused ? { status: "rejected", rejection: refused.rejection } : { status: "invited" };
}

/** An organizer takes a volunteer off a shift (until it starts); the volunteer gets a notice. */
export async function removeVolunteer(
  deps: PublishDeps,
  input: { shiftId: unknown; volunteerId: unknown },
): Promise<RemoveResult> {
  const auth = await authorizeShift(deps, input.shiftId);
  if (isDenied(auth)) return auth;
  if (typeof input.volunteerId !== "string") return NOT_FOUND;
  const check = await deps.invitations.removeVolunteer(
    auth.shiftId,
    input.volunteerId,
    auth.user.id,
    deps.now().toISOString(),
  );
  if (check.allowed) return { status: "removed" };
  return check.reason === "unknown-shift" ? NOT_FOUND : { status: "blocked", reason: check.reason };
}

/** The pending invitations to the event's shifts, for its organizers and admins only. */
export async function listEventInvitations(
  deps: PublishDeps,
  eventId: unknown,
): Promise<EventInvitationsResult> {
  const auth = await authorizeEvent(deps, eventId);
  if (isDenied(auth)) return auth;
  const [shifts, pending] = await Promise.all([
    deps.shifts.listByEvent(auth.event.id),
    deps.invitations.listPending(),
  ]);
  const ids = new Set(shifts.map((s) => s.id));
  return { status: "ok", invitations: pending.filter((i) => ids.has(i.shiftId)) };
}
