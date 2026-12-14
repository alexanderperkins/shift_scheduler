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
};

/**
 * The rows for `volunteerId`: non-cancelled shifts of the given events, ordered by start then id.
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
    .filter((shift) => !shift.cancelled && eventNames.has(shift.eventId))
    .sort(byStartThenId)
    .map((shift) => ({
      shiftId: shift.id,
      eventName: eventNames.get(shift.eventId) ?? "",
      start: shift.start,
      end: shift.end,
      spotsLeft: Math.max(0, shift.maxStaff - shift.assignedVolunteerIds.length),
      mine: shift.assignedVolunteerIds.includes(volunteerId),
      started: nowMs >= Date.parse(shift.start),
    }));
}
