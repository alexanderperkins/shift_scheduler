import { byStartThenId, findConflicts } from "@/lib/domain/conflicts";
import type { OrgEvent } from "@/lib/domain/event";
import type { CurrentUser, Role } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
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
};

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
  /** null when the user manages no org, so the section is hidden. */
  readonly managedOrgs: readonly ManagedOrgSummary[] | null;
  /** null when the user volunteers in no org, so the section is hidden. */
  readonly upcomingShifts: readonly UpcomingShift[] | null;
  readonly showAvailabilityPrompt: boolean;
  readonly managesAnyOrg: boolean;
  /** True when the user belongs to no org at all. */
  readonly isEmpty: boolean;
};

/** Builds the signed-in user's home page from their memberships, one section per kind of membership. */
export function buildHomeSummary({
  user,
  events,
  shifts,
  now,
  hasAvailability,
  upcomingLimit = 3,
}: HomeSummaryInput): HomeSummary {
  const nowMs = Date.parse(now);
  const upcoming = shifts
    .filter((shift) => !shift.cancelled && Date.parse(shift.end) > nowMs)
    .sort(byStartThenId);

  const managed = user.memberships.filter(
    (m): m is { orgId: string; role: "ORGANIZER" | "ORG_ADMIN" } =>
      m.role === "ORGANIZER" || m.role === "ORG_ADMIN",
  );
  const volunteers = user.memberships.some((m) => m.role === "VOLUNTEER");

  let managedOrgs: ManagedOrgSummary[] | null = null;
  if (managed.length > 0) {
    const conflicts = findConflicts(shifts);
    managedOrgs = managed.map(({ orgId, role }) => {
      const orgEvents = events.filter((event) => event.orgId === orgId);
      const orgShifts = upcoming.filter((s) => orgEvents.some((e) => e.id === s.eventId));
      const touching = (ids: ReadonlySet<string>) =>
        conflicts.filter(({ shiftIds: [a, b] }) => ids.has(a) || ids.has(b)).length;

      const summaries: ManagedEventSummary[] = [];
      for (const event of orgEvents) {
        const eventShifts = orgShifts.filter((s) => s.eventId === event.id);
        if (eventShifts.length === 0) continue;
        summaries.push({
          id: event.id,
          name: event.name,
          nextStart: eventShifts[0].start,
          understaffedCount: eventShifts.filter((s) => staffingStatus(s) === "understaffed").length,
          conflictCount: touching(new Set(eventShifts.map((s) => s.id))),
        });
      }
      summaries.sort((a, b) => Date.parse(a.nextStart) - Date.parse(b.nextStart));

      return {
        orgId,
        role,
        events: summaries,
        understaffedCount: summaries.reduce((n, e) => n + e.understaffedCount, 0),
        conflictCount: touching(new Set(orgShifts.map((s) => s.id))),
      };
    });
  }

  let upcomingShifts: UpcomingShift[] | null = null;
  if (volunteers) {
    const memberOrgIds = new Set(user.memberships.map((m) => m.orgId));
    const eventsById = new Map(events.map((event) => [event.id, event]));
    upcomingShifts = [];
    for (const shift of upcoming) {
      const event = eventsById.get(shift.eventId);
      if (!event || !memberOrgIds.has(event.orgId)) continue;
      if (!shift.assignedVolunteerIds.includes(user.id)) continue;
      upcomingShifts.push({
        shiftId: shift.id,
        eventId: event.id,
        eventName: event.name,
        start: shift.start,
        end: shift.end,
        address: event.address,
      });
    }
    upcomingShifts = upcomingShifts.slice(0, upcomingLimit);
  }

  return {
    managedOrgs,
    upcomingShifts,
    showAvailabilityPrompt: volunteers && hasAvailability === false,
    managesAnyOrg: managedOrgs !== null,
    isEmpty: user.memberships.length === 0,
  };
}
