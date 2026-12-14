import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { Shift } from "@/lib/domain/shift";

type ShiftWindow = Pick<Shift, "id" | "start" | "end" | "cancelled">;

/** A half-open [start, end) interval in epoch milliseconds. */
type Interval = { readonly start: number; readonly end: number };

const MS_PER_MINUTE = 60_000;

/** The part of a record that counts: inside its shift's [start, end), or null if the record doesn't count at all. */
function countedInterval(
  record: AttendanceRecord,
  shift: ShiftWindow | undefined,
): Interval | null {
  if (!record.confirmed || record.checkOut === null || !shift || shift.cancelled) return null;
  const start = Math.max(Date.parse(record.checkIn), Date.parse(shift.start));
  const end = Math.min(Date.parse(record.checkOut), Date.parse(shift.end));
  return end > start ? { start, end } : null;
}

/** Total length of the union of intervals, so overlapping time is counted once. */
function unionLength(intervals: readonly Interval[]): number {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  let total = 0;
  let coveredUntil = Number.NEGATIVE_INFINITY;
  for (const { start, end } of sorted) {
    const from = Math.max(start, coveredUntil);
    if (end > from) total += end - from;
    coveredUntil = Math.max(coveredUntil, end);
  }
  return total;
}

/** Whole minutes of confirmed service for one volunteer, per the PRD service hours rules: confirmed, complete records on non-cancelled shifts, clamped to each shift's [start, end), overlaps merged, floored once on the total. */
export function confirmedServiceMinutes(
  volunteerId: string,
  records: readonly AttendanceRecord[],
  shifts: readonly ShiftWindow[],
): number {
  const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));
  const intervals = records
    .filter((record) => record.volunteerId === volunteerId)
    .map((record) => countedInterval(record, shiftsById.get(record.shiftId)))
    .filter((interval): interval is Interval => interval !== null);
  return Math.floor(unionLength(intervals) / MS_PER_MINUTE);
}
