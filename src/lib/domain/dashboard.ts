import { byStartThenId, conflictsByShift, findConflicts } from "@/lib/domain/conflicts";
import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";
import { staffingStatus, type StaffingStatus } from "@/lib/domain/staffing-status";
import { summarizeStaffing } from "@/lib/domain/staffing-summary";

/** A double-booking on a dashboard row. The other shift's details are null when it belongs to another org. */
export type DashboardConflict = {
  readonly volunteerId: string;
  readonly otherShiftId: string | null;
  readonly otherShift: {
    readonly eventName: string;
    readonly start: string;
    readonly end: string;
  } | null;
};

export type DashboardRow = {
  readonly shift: Shift;
  readonly eventName: string;
  readonly status: StaffingStatus;
  readonly conflicts: readonly DashboardConflict[];
};

export type Dashboard = {
  readonly rows: readonly DashboardRow[];
  readonly counts: Readonly<Record<StaffingStatus, number>>;
  /** Volunteers still needed to bring every listed shift up to its minStaff. */
  readonly openSpots: number;
  /** Double-booked (volunteer, shift pair)s that touch at least one listed shift, each counted once. */
  readonly conflictCount: number;
};

export type DashboardInput = {
  /** The org's events. Only their shifts are listed. */
  readonly events: readonly OrgEvent[];
  /** Every shift in every org, so double-bookings across orgs are still caught. */
  readonly shifts: readonly Shift[];
  /** The current time (ISO 8601 UTC). Shifts that ended at or before it are left out. */
  readonly now: string;
  readonly includePast?: boolean;
};

/** Builds the organizer dashboard: upcoming non-cancelled shifts with staffing status and double-bookings. */
export function buildDashboard({
  events,
  shifts,
  now,
  includePast = false,
}: DashboardInput): Dashboard {
  const eventNames = new Map(events.map((event) => [event.id, event.name]));
  const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));
  const nowMs = Date.parse(now);

  const listed = shifts
    .filter(
      (shift) =>
        eventNames.has(shift.eventId) &&
        !shift.cancelled &&
        (includePast || Date.parse(shift.end) > nowMs),
    )
    .sort(byStartThenId);

  const conflicts = findConflicts(shifts);
  const byShift = conflictsByShift(conflicts);

  /** Our own shifts are shown in full; another org's shift is only flagged, never described. */
  function describe(volunteerId: string, otherShiftId: string): DashboardConflict {
    const other = shiftsById.get(otherShiftId);
    const eventName = other && eventNames.get(other.eventId);
    return other && eventName !== undefined
      ? { volunteerId, otherShiftId, otherShift: { eventName, start: other.start, end: other.end } }
      : { volunteerId, otherShiftId: null, otherShift: null };
  }

  const rows = listed.map((shift) => ({
    shift,
    eventName: eventNames.get(shift.eventId) ?? "",
    status: staffingStatus(shift),
    conflicts: (byShift.get(shift.id) ?? []).map((c) => describe(c.volunteerId, c.otherShiftId)),
  }));

  // Cancelled shifts are never listed, so the summary's cancelled count is always 0 and is dropped.
  const { understaffed, covered, overstaffed, openSpots } = summarizeStaffing(listed);

  const listedIds = new Set(listed.map((shift) => shift.id));
  const conflictCount = conflicts.filter(
    ({ shiftIds: [a, b] }) => listedIds.has(a) || listedIds.has(b),
  ).length;

  return { rows, counts: { understaffed, covered, overstaffed }, openSpots, conflictCount };
}
