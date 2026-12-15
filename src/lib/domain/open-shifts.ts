import { byStartThenId } from "@/lib/domain/conflicts";
import type { Shift } from "@/lib/domain/shift";

/**
 * The event's shifts someone could still be added to: not cancelled, not started (start is after
 * `now`, like checkSignup) and not full (assigned is below maxStaff). Ordered by start then id.
 */
export function openShifts(shifts: readonly Shift[], eventId: string, now: string): Shift[] {
  const nowMs = Date.parse(now);
  return shifts
    .filter(
      (s) =>
        s.eventId === eventId &&
        !s.cancelled &&
        Date.parse(s.start) > nowMs &&
        s.assignedVolunteerIds.length < s.maxStaff,
    )
    .sort(byStartThenId);
}
