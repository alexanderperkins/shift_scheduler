import type { AttendanceRecord } from "@/lib/domain/attendance";
import { canCheckIn, canCheckOut, canConfirm } from "@/lib/domain/check-in";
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

function byCheckInThenId(a: AttendanceRecord, b: AttendanceRecord): number {
  return Date.parse(a.checkIn) - Date.parse(b.checkIn) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function createInMemoryAttendanceRepository(
  seed: readonly AttendanceRecord[],
  {
    getShift = async () => null,
    newId = () => crypto.randomUUID(),
  }: InMemoryAttendanceOptions = {},
): InMemoryAttendanceRepository {
  const records = new Map(seed.map((record) => [record.id, { ...record }]));

  function sorted(list: Iterable<AttendanceRecord>): AttendanceRecord[] {
    return [...list].map((record) => ({ ...record })).sort(byCheckInThenId);
  }

  function find(shiftId: string, volunteerId: string): AttendanceRecord | null {
    for (const record of records.values()) {
      if (record.shiftId === shiftId && record.volunteerId === volunteerId) return record;
    }
    return null;
  }

  return {
    hasRecord(shiftId, volunteerId) {
      return find(shiftId, volunteerId) !== null;
    },
    async listByVolunteer(volunteerId) {
      return sorted([...records.values()].filter((record) => record.volunteerId === volunteerId));
    },
    async listByShifts(shiftIds) {
      const wanted = new Set(shiftIds);
      return sorted([...records.values()].filter((record) => wanted.has(record.shiftId)));
    },
    async get(id) {
      const record = records.get(id);
      return record ? { ...record } : null;
    },
    // After the shift is read, the check and the write run with no await in between: that is the atomic step.
    async checkIn(shiftId, volunteerId, now) {
      const shift = await getShift(shiftId);
      if (!shift) return { allowed: false, reason: "unknown-shift" };
      if (!shift.assignedVolunteerIds.includes(volunteerId)) {
        return { allowed: false, reason: "not-assigned" };
      }
      const check = canCheckIn(
        { volunteerId, shift, attendance: find(shiftId, volunteerId) },
        { id: volunteerId },
        now,
      );
      if (check.allowed) {
        const id = newId();
        records.set(id, {
          id,
          volunteerId,
          shiftId,
          checkIn: now,
          checkOut: null,
          confirmed: false,
        });
      }
      return check;
    },
    async checkOut(shiftId, volunteerId, now) {
      const record = find(shiftId, volunteerId);
      const check = canCheckOut(record, { id: volunteerId }, now);
      if (check.allowed && record) records.set(record.id, { ...record, checkOut: now });
      return check;
    },
    async confirm(id) {
      const record = records.get(id);
      if (!record) return { allowed: false, reason: "unknown-record" };
      const check = canConfirm(record);
      if (check.allowed) records.set(id, { ...record, confirmed: true });
      return check;
    },
  };
}
