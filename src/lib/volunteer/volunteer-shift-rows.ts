import { byStartThenId } from "@/lib/domain/conflicts";
import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";

/** What the volunteer shifts page shows for one shift. Deliberately has no list of other volunteers. */
export type VolunteerShiftRow = {
  readonly shiftId: string;
  readonly eventName: string;
  readonly start: string;
  readonly end: string;
  readonly spotsLeft: number;
  readonly mine: boolean;
  readonly started: boolean;
  /** Only ever true for a shift the volunteer is on: other cancelled shifts are left out. */
  readonly cancelled: boolean;
  /** At or after the shift's end (half-open). Only the volunteer's own ended shifts are kept. */
  readonly ended: boolean;
};

/**
 * The rows for `volunteerId`, ordered by start then id, from shifts of the given events.
 * Kept: open shifts that haven't ended, plus the volunteer's own shifts, so they still see a shift they
 * were on that got cancelled (until it ends) or that has ended. Others' cancelled or ended shifts are left out.
 * `now` is an ISO 8601 UTC string. Only counts and the volunteer's own status leave this function.
 */
export function volunteerShiftRows(
  shifts: readonly Shift[],
  events: readonly OrgEvent[],
  volunteerId: string,
  now: string,
): VolunteerShiftRow[] {
  const eventNames = new Map(events.map((event) => [event.id, event.name]));
  const nowMs = Date.parse(now);
  return shifts
    .filter((shift) => eventNames.has(shift.eventId))
    .map((shift) => ({
      shift,
      mine: shift.assignedVolunteerIds.includes(volunteerId),
      ended: nowMs >= Date.parse(shift.end),
    }))
    .filter(({ shift, mine, ended }) =>
      mine ? !(shift.cancelled && ended) : !shift.cancelled && !ended,
    )
    .sort((a, b) => byStartThenId(a.shift, b.shift))
    .map(({ shift, mine, ended }) => ({
      shiftId: shift.id,
      eventName: eventNames.get(shift.eventId) ?? "",
      start: shift.start,
      end: shift.end,
      spotsLeft: Math.max(0, shift.maxStaff - shift.assignedVolunteerIds.length),
      mine,
      started: nowMs >= Date.parse(shift.start),
      cancelled: shift.cancelled,
      ended,
    }));
}
