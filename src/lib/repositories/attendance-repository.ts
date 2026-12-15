import type { AttendanceRecord } from "@/lib/domain/attendance";

/**
 * Read side of attendance (check-in/check-out records). In-memory only for now: #18 adds the Prisma
 * `Attendance` model and implementation behind this interface, plus the writes (check-in/out, confirm).
 */
export interface AttendanceRepository {
  /** One volunteer's attendance records, ordered by check-in then id. */
  listByVolunteer(volunteerId: string): Promise<AttendanceRecord[]>;
}
