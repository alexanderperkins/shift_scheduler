import type { AttendanceRecord } from "@/lib/domain/attendance";
import { byStartThenId } from "@/lib/domain/conflicts";
import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";

export type HoursStatus = "pending" | "confirmed";
export type ShiftTiming = "upcoming" | "past";

/** What My Shifts shows for one shift. No staffing counts and no other volunteers' ids. */
export type MyShiftRow = {
  readonly shiftId: string;
  readonly eventName: string;
  readonly address: string | null;
  readonly start: string;
  readonly end: string;
  readonly cancelled: boolean;
  readonly timing: ShiftTiming;
  /** Set only for past, non-cancelled shifts. */
  readonly hoursStatus: HoursStatus | null;
};

export type MyShiftRowsInput = {
  readonly shifts: readonly Shift[];
  readonly events: readonly OrgEvent[];
  readonly attendance: readonly AttendanceRecord[];
  readonly volunteerId: string;
  /** The current time, ISO 8601 UTC. */
  readonly now: string;
};

/**
 * The PRD's "counts" rule for a record: confirmed by an organizer, with both a check-in and a check-out.
 * `checkIn` is always set (see AttendanceRecord), so only the check-out can be missing.
 */
function counts(record: AttendanceRecord): boolean {
  return record.confirmed && record.checkOut !== null;
}

/** Most recent start first, then id, for the past section. */
function byStartDescThenId(a: Shift, b: Shift): number {
  const diff = Date.parse(b.start) - Date.parse(a.start);
  return diff !== 0 ? diff : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * The rows for `volunteerId`: only shifts they are assigned to whose event is in `events`.
 * Upcoming first (soonest first), then past (most recent first). A shift is past once it has ended,
 * since shifts are half-open [start, end).
 */
export function myShiftRows({
  shifts,
  events,
  attendance,
  volunteerId,
  now,
}: MyShiftRowsInput): MyShiftRow[] {
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const nowMs = Date.parse(now);
  const confirmedShiftIds = new Set(
    attendance
      .filter((record) => record.volunteerId === volunteerId && counts(record))
      .map((record) => record.shiftId),
  );

  const mine = shifts.filter(
    (shift) => shift.assignedVolunteerIds.includes(volunteerId) && eventsById.has(shift.eventId),
  );
  const isPast = (shift: Shift) => nowMs >= Date.parse(shift.end);
  const upcoming = mine.filter((shift) => !isPast(shift)).sort(byStartThenId);
  const past = mine.filter(isPast).sort(byStartDescThenId);

  const toRow = (shift: Shift, timing: ShiftTiming): MyShiftRow => {
    const event = eventsById.get(shift.eventId);
    return {
      shiftId: shift.id,
      eventName: event?.name ?? "",
      address: event?.address ?? null,
      start: shift.start,
      end: shift.end,
      cancelled: shift.cancelled,
      timing,
      hoursStatus:
        timing === "past" && !shift.cancelled
          ? confirmedShiftIds.has(shift.id)
            ? "confirmed"
            : "pending"
          : null,
    };
  };

  return [
    ...upcoming.map((shift) => toRow(shift, "upcoming")),
    ...past.map((shift) => toRow(shift, "past")),
  ];
}
