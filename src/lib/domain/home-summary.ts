import { byStartThenId, findConflicts, type Conflict } from "@/lib/domain/conflicts";
import type { OrgEvent } from "@/lib/domain/event";
import type { CurrentUser, Membership, Role } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import { sortMembers } from "@/lib/domain/org-admin";
import { staffingStatus } from "@/lib/domain/staffing-status";

export type HomeSummaryInput = {
  readonly user: CurrentUser;
  /** Events of the orgs the user belongs to. Events of other orgs are ignored. */
  readonly events: readonly OrgEvent[];
  /** Every shift in every org, so double-bookings across orgs are still counted. */
  readonly shifts: readonly Shift[];
  /** The current time (ISO 8601 UTC). Shifts that ended at or before it are left out. */
  readonly now: string;
  /** Whether the user has saved availability; null when it can't be known yet (#13). */
  readonly hasAvailability: boolean | null;
  /** How many of the user's upcoming shifts to show. Default 3. */
  readonly upcomingLimit?: number;
  /** Display names of the user's orgs, by org id. An org without one is shown by its id. */
  readonly orgNames?: Readonly<Record<string, string>>;
};

/** One org the user belongs to, for the "My organizations" list. */
export type HomeOrg = { readonly orgId: string; readonly name: string; readonly role: Role };

export type ManagedEventSummary = {
  readonly id: string;
  readonly name: string;
  /** Start of the event's next non-cancelled shift. */
  readonly nextStart: string;
  readonly understaffedCount: number;
  readonly conflictCount: number;
};

export type ManagedOrgSummary = {
  readonly orgId: string;
  readonly role: Extract<Role, "ORGANIZER" | "ORG_ADMIN">;
  readonly events: readonly ManagedEventSummary[];
  readonly understaffedCount: number;
  readonly conflictCount: number;
};

export type UpcomingShift = {
  readonly shiftId: string;
  readonly eventId: string;
  readonly eventName: string;
  readonly start: string;
  readonly end: string;
  readonly address: string | null;
};

export type HomeSummary = {
  /** Every org the user belongs to: admins first, then organizers, then volunteers, each by name. */
  readonly orgs: readonly HomeOrg[];
  /** null when the user manages no org, so the section is hidden. */
  readonly managedOrgs: readonly ManagedOrgSummary[] | null;
  /** null when the user volunteers in no org, so the section is hidden. */
  readonly upcomingShifts: readonly UpcomingShift[] | null;
  readonly showAvailabilityPrompt: boolean;
  readonly managesAnyOrg: boolean;
  /** True when the user belongs to no org at all. */
  readonly isEmpty: boolean;
};

type ManagerRole = ManagedOrgSummary["role"];
type ManagedMembership = Membership & { readonly role: ManagerRole };

function isManager(m: Membership): m is ManagedMembership {
  return m.role === "ORGANIZER" || m.role === "ORG_ADMIN";
}

/** Double-booked (volunteer, shift pair)s that touch at least one of `shiftIds`, each counted once. */
function countTouching(conflicts: readonly Conflict[], shiftIds: ReadonlySet<string>): number {
  return conflicts.filter(({ shiftIds: [a, b] }) => shiftIds.has(a) || shiftIds.has(b)).length;
}

/** One managed org: its events with an upcoming shift, soonest first, with staffing and double-booking counts. */
function summarizeOrg(
  { orgId, role }: ManagedMembership,
  events: readonly OrgEvent[],
  upcoming: readonly Shift[],
  conflicts: readonly Conflict[],
): ManagedOrgSummary {
  const eventSummaries: ManagedEventSummary[] = [];
  const orgShiftIds = new Set<string>();
  for (const event of events) {
    if (event.orgId !== orgId) continue;
    // `upcoming` is sorted, so the first shift is the event's next one.
    const eventShifts = upcoming.filter((shift) => shift.eventId === event.id);
    if (eventShifts.length === 0) continue;
    const ids = new Set(eventShifts.map((shift) => shift.id));
    ids.forEach((id) => orgShiftIds.add(id));
    eventSummaries.push({
      id: event.id,
      name: event.name,
      nextStart: eventShifts[0].start,
      understaffedCount: eventShifts.filter((shift) => staffingStatus(shift) === "understaffed")
        .length,
      conflictCount: countTouching(conflicts, ids),
    });
  }
  eventSummaries.sort((a, b) =>
    byStartThenId({ id: a.id, start: a.nextStart }, { id: b.id, start: b.nextStart }),
  );

  return {
    orgId,
    role,
    events: eventSummaries,
    understaffedCount: eventSummaries.reduce((sum, event) => sum + event.understaffedCount, 0),
    conflictCount: countTouching(conflicts, orgShiftIds),
  };
}

/** The user's own next shifts on events of orgs they belong to, soonest first. */
function ownUpcomingShifts(
  user: CurrentUser,
  events: readonly OrgEvent[],
  upcoming: readonly Shift[],
  limit: number,
): UpcomingShift[] {
  const memberOrgIds = new Set(user.memberships.map((m) => m.orgId));
  const eventsById = new Map(
    events.filter((event) => memberOrgIds.has(event.orgId)).map((event) => [event.id, event]),
  );
  return upcoming
    .filter(
      (shift) => eventsById.has(shift.eventId) && shift.assignedVolunteerIds.includes(user.id),
    )
    .slice(0, limit)
    .map((shift) => {
      const event = eventsById.get(shift.eventId)!;
      return {
        shiftId: shift.id,
        eventId: event.id,
        eventName: event.name,
        start: shift.start,
        end: shift.end,
        address: event.address,
      };
    });
}

/**
 * Builds the signed-in user's home page from their memberships: "Events I manage" for orgs they
 * organize or administer, and "My upcoming shifts" when they volunteer anywhere. Each section is
 * null when it doesn't apply, so a user with one kind of membership sees only that section.
 */
export function buildHomeSummary({
  user,
  events,
  shifts,
  now,
  hasAvailability,
  upcomingLimit = 3,
  orgNames = {},
}: HomeSummaryInput): HomeSummary {
  const nowMs = Date.parse(now);
  const upcoming = shifts
    .filter((shift) => !shift.cancelled && Date.parse(shift.end) > nowMs)
    .sort(byStartThenId);

  const managed = user.memberships.filter(isManager);
  const volunteers = user.memberships.some((m) => m.role === "VOLUNTEER");

  let managedOrgs: ManagedOrgSummary[] | null = null;
  if (managed.length > 0) {
    // All shifts, so a volunteer double-booked across orgs is still counted.
    const conflicts = findConflicts(shifts);
    managedOrgs = managed.map((membership) =>
      summarizeOrg(membership, events, upcoming, conflicts),
    );
  }

  const orgs = sortMembers(
    user.memberships.map((m) => ({
      userId: m.orgId,
      name: orgNames[m.orgId] ?? m.orgId,
      role: m.role,
    })),
  ).map(({ userId, name, role }) => ({ orgId: userId, name, role }));

  return {
    orgs,
    managedOrgs,
    upcomingShifts: volunteers ? ownUpcomingShifts(user, events, upcoming, upcomingLimit) : null,
    showAvailabilityPrompt: volunteers && hasAvailability === false,
    managesAnyOrg: managedOrgs !== null,
    isEmpty: user.memberships.length === 0,
  };
}
