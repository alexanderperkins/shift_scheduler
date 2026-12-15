import type { AttendanceRecord } from "@/lib/domain/attendance";

/** The hours badge on an ended shift. */
export type HoursStatus = "confirmed" | "pending" | "not-checked-in";

/**
 * `volunteerId`'s hours status on `shiftId`, from their attendance records only (others' are ignored).
 * Confirmed when a record counts under the PRD's service hours rule (confirmed by an organizer, with a
 * check-in and a check-out); pending when they have a record that doesn't count yet; otherwise not checked in.
 */
export function hoursStatus(
  records: readonly AttendanceRecord[],
  volunteerId: string,
  shiftId: string,
): HoursStatus {
  const mine = records.filter(
    (record) => record.volunteerId === volunteerId && record.shiftId === shiftId,
  );
  if (mine.length === 0) return "not-checked-in";
  return mine.some((record) => record.confirmed && record.checkOut !== null)
    ? "confirmed"
    : "pending";
}
