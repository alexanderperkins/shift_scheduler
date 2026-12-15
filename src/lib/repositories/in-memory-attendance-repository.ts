import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { AttendanceRepository } from "@/lib/repositories/attendance-repository";

function byCheckInThenId(a: AttendanceRecord, b: AttendanceRecord): number {
  return Date.parse(a.checkIn) - Date.parse(b.checkIn) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function createInMemoryAttendanceRepository(
  seed: readonly AttendanceRecord[],
): AttendanceRepository {
  const records = seed.map((record) => ({ ...record }));

  return {
    async listByVolunteer(volunteerId) {
      return records
        .filter((record) => record.volunteerId === volunteerId)
        .map((record) => ({ ...record }))
        .sort(byCheckInThenId);
    },
  };
}
