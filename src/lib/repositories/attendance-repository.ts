import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { CheckInCheck, CheckOutCheck, ConfirmCheck } from "@/lib/domain/check-in";

/** The outcome of a check-in: canCheckIn's, or the shift is gone, or the volunteer isn't on it. */
export type CheckInResult =
  CheckInCheck | { readonly allowed: false; readonly reason: "unknown-shift" | "not-assigned" };

/** The outcome of confirming a record: canConfirm's, or there is no such record. */
export type ConfirmResult =
  ConfirmCheck | { readonly allowed: false; readonly reason: "unknown-record" };

/**
 * Attendance (check-in/check-out records, issue #18). In-memory for tests and no-DB runs; Prisma when
 * DATABASE_URL is set. A volunteer has at most one record per shift. Writes run their domain check and
 * the write as one atomic step, so a double click or two organizers can't write twice.
 */
export interface AttendanceRepository {
  /** One volunteer's attendance records, ordered by check-in then id. */
  listByVolunteer(volunteerId: string): Promise<AttendanceRecord[]>;
  /** The records on these shifts, ordered by check-in then id. */
  listByShifts(shiftIds: readonly string[]): Promise<AttendanceRecord[]>;
  get(id: string): Promise<AttendanceRecord | null>;
  /** Runs canCheckIn at `now` for the volunteer's assignment and, only when allowed, adds their record. */
  checkIn(shiftId: string, volunteerId: string, now: string): Promise<CheckInResult>;
  /** Runs canCheckOut at `now` on the volunteer's record for the shift and, only when allowed, sets checkOut. */
  checkOut(shiftId: string, volunteerId: string, now: string): Promise<CheckOutCheck>;
  /** Runs canConfirm on the record and, only when allowed, marks it confirmed by `confirmedById`. */
  confirm(id: string, confirmedById: string, now: string): Promise<ConfirmResult>;
}
