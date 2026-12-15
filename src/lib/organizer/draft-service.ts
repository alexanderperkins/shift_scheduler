import { DraftAgentError, type DraftAgent, type DraftAgentInput } from "@/lib/ai/draft-agent";
import {
  planInvitations,
  withPendingInvitations,
  type ShiftInvitation,
} from "@/lib/domain/invitation";
import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";
import type { DraftRun } from "@/lib/domain/draft-run";
import { canManageEvents, type CurrentUser } from "@/lib/domain/permissions";
import type { AvailabilityRepository } from "@/lib/repositories/availability-repository";
import type { DraftCooldownRepository } from "@/lib/repositories/draft-cooldown-repository";
import type { DraftRunRepository } from "@/lib/repositories/draft-run-repository";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { InvitationRepository } from "@/lib/repositories/invitation-repository";
import type { OrgRepository } from "@/lib/repositories/org-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";
import type { UserRepository } from "@/lib/repositories/user-repository";
import { listOrgAvailability } from "@/lib/volunteer/availability-service";

export type DraftDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly users: Pick<UserRepository, "listVolunteerIds">;
  readonly orgs: Pick<OrgRepository, "listMembers">;
  readonly availability: AvailabilityRepository;
  readonly drafts: DraftRunRepository;
  readonly cooldowns: DraftCooldownRepository;
  readonly agent: DraftAgent;
  /** Pending invitations hold a spot (#17), so the drafter sees them as taken. */
  readonly invitations: Pick<InvitationRepository, "listPending">;
  readonly now: () => Date;
};

export type DraftScheduleResult =
  | { readonly status: "saved"; readonly run: DraftRun }
  | { readonly status: "failed"; readonly message: string }
  | { readonly status: "cooling-down"; readonly retryAfterSeconds: number }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

export type LatestDraftResult =
  | { readonly status: "ok"; readonly run: DraftRun | null }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

type Denied = { readonly status: "forbidden" } | { readonly status: "not-found" };

type Authorized = { readonly event: OrgEvent; readonly user: CurrentUser };

/** Loads the event and checks, against the org stored on it, that the user may manage it. */
async function authorize(
  deps: Pick<DraftDeps, "user" | "events">,
  eventId: unknown,
): Promise<Authorized | Denied> {
  if (typeof eventId !== "string") return { status: "not-found" };
  const event = await deps.events.get(eventId);
  if (!event) return { status: "not-found" };
  const { user } = deps;
  return user && canManageEvents(user, event.orgId) ? { event, user } : { status: "forbidden" };
}

function isDenied(value: Authorized | Denied): value is Denied {
  return "status" in value;
}

/** Everything the drafter sees, loaded on the server and scoped to the event's org. */
async function loadDraftInput(
  deps: DraftDeps,
  event: OrgEvent,
): Promise<{
  input: DraftAgentInput;
  invitations: readonly ShiftInvitation[];
  shifts: readonly Shift[];
} | null> {
  const [shifts, invitations, volunteerIds, members, windows] = await Promise.all([
    deps.shifts.listAll(),
    deps.invitations.listPending(),
    deps.users.listVolunteerIds(event.orgId),
    deps.orgs.listMembers(event.orgId),
    listOrgAvailability(deps, event.orgId),
  ]);
  if (windows.status !== "ok") return null;
  const names = new Map(members.map((m) => [m.userId, m.name]));
  const input: DraftAgentInput = {
    eventId: event.id,
    eventName: event.name,
    // The drafter sees pending invitees as on their shifts, so it doesn't offer their spots again.
    shifts: withPendingInvitations(shifts, invitations),
    availability: windows.windows,
    volunteerIds,
    volunteers: volunteerIds.map((id) => ({ id, name: names.get(id) ?? id })),
    now: deps.now().toISOString(),
  };
  return { input, invitations, shifts };
}

/**
 * Runs the drafter for an event the user manages, checks every proposal with validateDraft and
 * saves the run as a DraftRun. A paid (Claude) draft first claims the event's one-minute cooldown (draftCooldownLeft). Nobody is signed up or invited: that happens only on publish (#17).
 */
export async function draftSchedule(
  deps: DraftDeps,
  eventId: unknown,
): Promise<DraftScheduleResult> {
  const auth = await authorize(deps, eventId);
  if (isDenied(auth)) return auth;
  const { event, user } = auth;
  if (deps.agent.usesApi) {
    // Claimed before the drafter runs and kept if it fails, so retries can't skip the wait.
    const claim = await deps.cooldowns.claim(event.id, deps.now().toISOString());
    if (!claim.claimed)
      return { status: "cooling-down", retryAfterSeconds: claim.retryAfterSeconds };
  }
  const loaded = await loadDraftInput(deps, event);
  if (!loaded) return { status: "forbidden" };
  const { input } = loaded;

  let result: Awaited<ReturnType<DraftAgent["draft"]>>;
  try {
    result = await deps.agent.draft(input);
  } catch (error) {
    if (error instanceof DraftAgentError) return { status: "failed", message: error.message };
    throw error;
  }
  // The drafter's output is untrusted: only what passes the manual sign-up rules is accepted.
  const { accepted, rejected } = planInvitations({
    ...input,
    shifts: loaded.shifts,
    invitations: loaded.invitations,
    proposed: result.proposed,
  });
  const run = await deps.drafts.create({
    eventId: event.id,
    createdById: user.id,
    model: result.model,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    accepted,
    rejected,
    createdAt: input.now,
  });
  return { status: "saved", run };
}

/** The event's newest draft, for the event's organizers and admins only. */
export async function loadLatestDraft(
  deps: Pick<DraftDeps, "user" | "events" | "drafts">,
  eventId: unknown,
): Promise<LatestDraftResult> {
  const auth = await authorize(deps, eventId);
  if (isDenied(auth)) return auth;
  return { status: "ok", run: await deps.drafts.latestForEvent(auth.event.id) };
}
