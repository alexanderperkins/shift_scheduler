import { byStartThenId } from "@/lib/domain/conflicts";
import type { EventCategory, OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";

/** One shift on Browse events (#21). Only a count leaves this module, never who is on the shift. */
export type BrowseShift = {
  readonly shiftId: string;
  readonly start: string;
  readonly end: string;
  readonly spotsLeft: number;
};

export type BrowseEvent = {
  readonly eventId: string;
  readonly name: string;
  readonly category: EventCategory;
  readonly address: string | null;
  readonly description: string | null;
  readonly link: string | null;
  /** Upcoming (not yet started) and not cancelled, ordered by start then id. */
  readonly shifts: readonly BrowseShift[];
};

/**
 * The events in the given order, each with its upcoming non-cancelled shifts and open spots at `now`
 * (ISO 8601 UTC). A shift that has started is left out, because sign-up is closed from its start.
 */
export function browseEvents(
  events: readonly OrgEvent[],
  shifts: readonly Shift[],
  now: string,
): BrowseEvent[] {
  const nowMs = Date.parse(now);
  const upcoming = shifts
    .filter((shift) => !shift.cancelled && Date.parse(shift.start) > nowMs)
    .sort(byStartThenId);

  return events.map((event) => ({
    eventId: event.id,
    name: event.name,
    category: event.category,
    address: event.address,
    description: event.description ?? null,
    link: event.link ?? null,
    shifts: upcoming
      .filter((shift) => shift.eventId === event.id)
      .map((shift) => ({
        shiftId: shift.id,
        start: shift.start,
        end: shift.end,
        spotsLeft: Math.max(0, shift.maxStaff - shift.assignedVolunteerIds.length),
      })),
  }));
}
