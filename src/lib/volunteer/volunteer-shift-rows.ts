import type { AttendanceRecord } from "@/lib/domain/attendance";
import { canCheckIn, canCheckOut } from "@/lib/domain/check-in";
import { byStartThenId } from "@/lib/domain/conflicts";
import type { OrgEvent } from "@/lib/domain/event";
import { hoursStatus, type HoursStatus } from "@/lib/domain/hours-status";
import type { Shift } from "@/lib/domain/shift";

/** What the volunteer shifts page shows for one shift. Deliberately has no list of other volunteers. */
export type VolunteerShiftRow = {
  readonly shiftId: string;
  readonly eventName: string;
  readonly address: string | null;
  readonly start: string;
  readonly end: string;
  readonly spotsLeft: number;
  readonly mine: boolean;
  readonly started: boolean;
  /** Only ever true for a shift the volunteer is on: other cancelled shifts are left out. */
  readonly cancelled: boolean;
  /** At or after the shift's end (half-open). Only the volunteer's own ended shifts are kept. */
  readonly ended: boolean;
  /** The volunteer's hours status, set only on their ended shifts. */
  readonly hours: HoursStatus | null;
  /** True once the volunteer has a record on this shift (then they can't withdraw). */
  readonly checkedIn: boolean;
  /** The attendance button to offer the volunteer on this shift, if any (issue #18). */
  readonly attendanceAction: "check-in" | "check-out" | null;
};

/** Whether the volunteer has checked in to their shift, and which attendance button applies now. */
function attendanceFor(
  shift: Shift,
  mine: boolean,
  attendance: readonly AttendanceRecord[],
  volunteerId: string,
  now: string,
): Pick<VolunteerShiftRow, "checkedIn" | "attendanceAction"> {
  if (!mine) return { checkedIn: false, attendanceAction: null };
  const record =
    attendance.find((r) => r.volunteerId === volunteerId && r.shiftId === shift.id) ?? null;
  const user = { id: volunteerId };
  if (canCheckOut(record, user, now).allowed) {
    return { checkedIn: true, attendanceAction: "check-out" };
  }
  const canStart = canCheckIn({ volunteerId, shift, attendance: record }, user, now).allowed;
  return { checkedIn: record !== null, attendanceAction: canStart ? "check-in" : null };
}

/**
 * The rows for `volunteerId`, ordered by start then id, from shifts of the given events.
 * Kept: open shifts that haven't ended, plus the volunteer's own shifts, so they still see a shift they
 * were on that got cancelled (until it ends) or that has ended. Others' cancelled or ended shifts are left out.
 * `now` is an ISO 8601 UTC string. `attendance` may hold anyone's records; only the volunteer's are read.
 * Only counts and the volunteer's own status leave this function.
 */
export function volunteerShiftRows(
  shifts: readonly Shift[],
  events: readonly OrgEvent[],
  volunteerId: string,
  now: string,
  attendance: readonly AttendanceRecord[] = [],
): VolunteerShiftRow[] {
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const nowMs = Date.parse(now);
  return shifts
    .filter((shift) => eventsById.has(shift.eventId))
    .map((shift) => ({
      shift,
      mine: shift.assignedVolunteerIds.includes(volunteerId),
      ended: nowMs >= Date.parse(shift.end),
    }))
    .filter(({ shift, mine, ended }) =>
      mine ? !(shift.cancelled && ended) : !shift.cancelled && !ended,
    )
    .sort((a, b) => byStartThenId(a.shift, b.shift))
    .map(({ shift, mine, ended }) => {
      const event = eventsById.get(shift.eventId);
      return {
        shiftId: shift.id,
        eventName: event?.name ?? "",
        address: event?.address ?? null,
        start: shift.start,
        end: shift.end,
        spotsLeft: Math.max(0, shift.maxStaff - shift.assignedVolunteerIds.length),
        mine,
        started: nowMs >= Date.parse(shift.start),
        cancelled: shift.cancelled,
        ended,
        hours: mine && ended ? hoursStatus(attendance, volunteerId, shift.id) : null,
        ...attendanceFor(shift, mine, attendance, volunteerId, now),
      };
    });
}

/** The volunteer's own shifts that haven't ended (including one in progress or cancelled), soonest first. */
export function myUpcomingShifts(rows: readonly VolunteerShiftRow[]): VolunteerShiftRow[] {
  return rows.filter((row) => row.mine && !row.ended);
}
