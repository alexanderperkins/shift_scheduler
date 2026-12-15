import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { Shift } from "@/lib/domain/shift";
import type { AttendanceRepository } from "@/lib/repositories/attendance-repository";

export type InMemoryAttendanceRepository = AttendanceRepository & {
  /** True when the volunteer has a record on the shift. Synchronous, so the in-memory withdraw stays atomic. */
  hasRecord(shiftId: string, volunteerId: string): boolean;
};

export type InMemoryAttendanceOptions = {
  /** Reads a shift for check-in. Defaults to "no shifts". */
  getShift?: (id: string) => Promise<Shift | null>;
  /** Makes ids for new records. Tests inject a counter so ids are deterministic. */
  newId?: () => string;
};

export function createInMemoryAttendanceRepository(
  _seed: readonly AttendanceRecord[],
  _options: InMemoryAttendanceOptions = {},
): InMemoryAttendanceRepository {
  throw new Error("not implemented yet");
}
