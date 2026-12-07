import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { Shift } from "@/lib/domain/shift";

/** Whole minutes of confirmed service for one volunteer: confirmed, complete records on non-cancelled shifts, clamped to each shift's [start, end), overlaps merged, floored once. */
export function confirmedServiceMinutes(
  volunteerId: string,
  records: readonly AttendanceRecord[],
  shifts: readonly Pick<Shift, "id" | "start" | "end" | "cancelled">[],
): number {
  const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));
  const intervals: [number, number][] = [];
  for (const record of records) {
    if (record.volunteerId !== volunteerId || !record.confirmed || record.checkOut === null) continue;
    const shift = shiftsById.get(record.shiftId);
    if (!shift || shift.cancelled) continue;
    const start = Math.max(Date.parse(record.checkIn), Date.parse(shift.start));
    const end = Math.min(Date.parse(record.checkOut), Date.parse(shift.end));
    if (end > start) intervals.push([start, end]);
  }
  intervals.sort((a, b) => a[0] - b[0]);
  let totalMs = 0;
  let current: [number, number] | null = null;
  for (const interval of intervals) {
    if (current && interval[0] <= current[1]) {
      current[1] = Math.max(current[1], interval[1]);
    } else {
      if (current) totalMs += current[1] - current[0];
      current = [interval[0], interval[1]];
    }
  }
  if (current) totalMs += current[1] - current[0];
  return Math.floor(totalMs / 60_000);
}
