import { byStartThenId } from "@/lib/domain/conflicts";
import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";

/** A shift the volunteer is signed up for, as the availability calendar shows it. No other volunteers. */
export type OccupiedShift = {
  readonly id: string;
  readonly eventName: string;
  readonly start: string;
  readonly end: string;
};

/**
 * The non-cancelled shifts `volunteerId` is assigned to, ordered by start then id, each with its event's
 * name ("Shift" when the event isn't in `events`). Cancelled shifts are left out: they no longer take up time.
 */
export function occupiedShifts(
  shifts: readonly Shift[],
  events: readonly OrgEvent[],
  volunteerId: string,
): OccupiedShift[] {
  const eventNames = new Map(events.map((event) => [event.id, event.name]));
  return shifts
    .filter((shift) => !shift.cancelled && shift.assignedVolunteerIds.includes(volunteerId))
    .sort(byStartThenId)
    .map((shift) => ({
      id: shift.id,
      eventName: eventNames.get(shift.eventId) ?? "Shift",
      start: shift.start,
      end: shift.end,
    }));
}
