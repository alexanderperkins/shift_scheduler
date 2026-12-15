import { inboxSummary } from "@/lib/domain/invitation";
import { canVolunteerIn, type CurrentUser } from "@/lib/domain/permissions";
import type { SignupBlockReason } from "@/lib/domain/signup";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { InvitationRepository } from "@/lib/repositories/invitation-repository";
import type { OrgRepository } from "@/lib/repositories/org-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

/** Everything the bell and the inbox need (issue #17), injected so tests can fake it. */
export type InboxDeps = {
  readonly user: CurrentUser | null;
  readonly events: Pick<EventRepository, "get">;
  readonly shifts: ShiftRepository;
  readonly invitations: InvitationRepository;
  readonly orgs: Pick<OrgRepository, "listMembers">;
  readonly now: () => Date;
};

/** An open invitation, with only what the volunteer needs to decide. */
export type InboxInvitation = {
  readonly id: string;
  readonly eventName: string;
  readonly start: string;
  readonly end: string;
  readonly invitedByName: string;
};

/** An invitation the volunteer already answered, for a shift that hasn't started. */
export type InboxAnswered = {
  readonly id: string;
  readonly eventName: string;
  readonly start: string;
  readonly end: string;
  readonly status: "accepted" | "declined";
};

export type InboxNotice = {
  readonly id: string;
  readonly eventName: string;
  readonly start: string;
  readonly end: string;
  readonly read: boolean;
};

export type InboxResult =
  | {
      readonly status: "ok";
      readonly unreadCount: number;
      readonly invitations: readonly InboxInvitation[];
      readonly answered: readonly InboxAnswered[];
      readonly notices: readonly InboxNotice[];
    }
  | { readonly status: "signed-out" };

export type RespondResult =
  | { readonly status: "accepted" }
  | { readonly status: "declined" }
  | { readonly status: "blocked"; readonly reason: SignupBlockReason | "not-pending" }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

/** The signed-in user's own invitations, notices and every shift, read in parallel. */
async function load(deps: InboxDeps, userId: string) {
  const [all, notices, shifts] = await Promise.all([
    deps.invitations.listForVolunteer(userId),
    deps.invitations.listNotices(userId),
    deps.shifts.listAll(),
  ]);
  const summary = inboxSummary({
    shifts,
    invitations: all,
    notices,
    now: deps.now().toISOString(),
  });
  return { summary, all, notices, shifts };
}

/** The bell's number: open invitations plus unread notices. 0 when signed out. */
export async function countUnread(deps: InboxDeps): Promise<number> {
  if (!deps.user) return 0;
  return (await load(deps, deps.user.id)).summary.unreadCount;
}

/**
 * The signed-in user's inbox: their open invitations (event, time, who invited them) and the
 * notices that they were removed from a shift. Always the current user's, never an id from the browser.
 */
export async function loadInbox(deps: InboxDeps): Promise<InboxResult> {
  const { user } = deps;
  if (!user) return { status: "signed-out" };
  const { summary, all, notices, shifts } = await load(deps, user.id);

  const shiftById = new Map(shifts.map((s) => [s.id, s]));
  const now = deps.now().getTime();
  const answered = all.filter((i) => {
    const shift = shiftById.get(i.shiftId);
    return i.status !== "pending" && shift !== undefined && Date.parse(shift.start) > now;
  });
  const eventIds = [
    ...new Set(
      [...summary.open, ...answered, ...notices].flatMap(
        (x) => shiftById.get(x.shiftId)?.eventId ?? [],
      ),
    ),
  ];
  const events = new Map(
    (await Promise.all(eventIds.map((id) => deps.events.get(id))))
      .filter((e) => e !== null)
      .map((e) => [e.id, e]),
  );
  const orgIds = [...new Set([...events.values()].map((e) => e.orgId))];
  const names = new Map(
    (await Promise.all(orgIds.map((id) => deps.orgs.listMembers(id))))
      .flat()
      .map((m) => [m.userId, m.name]),
  );
  const where = (shiftId: string) => {
    const shift = shiftById.get(shiftId);
    const event = shift ? events.get(shift.eventId) : undefined;
    return shift && event ? { eventName: event.name, start: shift.start, end: shift.end } : null;
  };

  return {
    status: "ok",
    unreadCount: summary.unreadCount,
    invitations: summary.open.flatMap((i) => {
      const place = where(i.shiftId);
      if (!place) return [];
      return [{ id: i.id, ...place, invitedByName: names.get(i.invitedById) ?? "An organizer" }];
    }),
    answered: answered.flatMap((i) => {
      const place = where(i.shiftId);
      return place && i.status !== "pending" ? [{ id: i.id, ...place, status: i.status }] : [];
    }),
    notices: notices.flatMap((n) => {
      const place = where(n.shiftId);
      return place ? [{ id: n.id, ...place, read: n.read }] : [];
    }),
  };
}

/** Marks the current user's removal notices read (they have seen the inbox). */
export async function markInboxRead(deps: InboxDeps): Promise<void> {
  if (deps.user) await deps.invitations.markNoticesRead(deps.user.id);
}

/**
 * The current user accepts or declines one of their own invitations. Someone else's id is "not
 * found". To accept, they must still be a volunteer of the event's org; the repository re-runs the
 * sign-up checks and writes the assignment in the same step.
 */
export async function respondToInvitation(
  deps: InboxDeps,
  id: unknown,
  answer: unknown,
): Promise<RespondResult> {
  const { user } = deps;
  if (!user) return { status: "forbidden" };
  if (typeof id !== "string" || (answer !== "accept" && answer !== "decline")) {
    return { status: "not-found" };
  }
  const now = deps.now().toISOString();
  if (answer === "decline") {
    const check = await deps.invitations.decline(id, user.id, now);
    if (check.allowed) return { status: "declined" };
    return check.reason === "not-found"
      ? { status: "not-found" }
      : { status: "blocked", reason: check.reason };
  }

  const invitation = (await deps.invitations.listForVolunteer(user.id)).find((i) => i.id === id);
  if (!invitation) return { status: "not-found" };
  const shift = await deps.shifts.get(invitation.shiftId);
  const event = shift ? await deps.events.get(shift.eventId) : null;
  if (!event) return { status: "not-found" };
  if (!canVolunteerIn(user, event.orgId)) return { status: "forbidden" };

  const check = await deps.invitations.accept(id, user.id, now);
  if (check.allowed) return { status: "accepted" };
  return check.reason === "not-found"
    ? { status: "not-found" }
    : { status: "blocked", reason: check.reason };
}
