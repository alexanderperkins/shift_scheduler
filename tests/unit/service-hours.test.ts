import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { Shift } from "@/lib/domain/shift";
import { confirmedServiceMinutes } from "@/lib/domain/service-hours";

const DAY = "2026-12-05";
const VOL = "vol-ana";

/** An ISO 8601 UTC instant on the fixed day, from "HH:MM" or "HH:MM:SS". */
function at(time: string): string {
  const withSeconds = time.length === 5 ? `${time}:00` : time;
  return `${DAY}T${withSeconds}.000Z`;
}

function makeShift(id: string, start: string, end: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "evt-1",
    start: at(start),
    end: at(end),
    minStaff: 1,
    maxStaff: 5,
    cancelled: false,
    assignedVolunteerIds: [VOL],
    ...overrides,
  };
}

function makeRecord(
  id: string,
  shiftId: string,
  checkIn: string,
  checkOut: string | null,
  overrides: Partial<AttendanceRecord> = {},
): AttendanceRecord {
  return {
    id,
    volunteerId: VOL,
    shiftId,
    checkIn: at(checkIn),
    checkOut: checkOut === null ? null : at(checkOut),
    confirmed: true,
    ...overrides,
  };
}

const s1 = makeShift("s1", "13:00", "15:00");

describe("confirmedServiceMinutes", () => {
  it("returns 0 when the volunteer has no records", () => {
    expect(confirmedServiceMinutes(VOL, [], [s1])).toBe(0);
  });

  it("counts a confirmed record that exactly matches the shift", () => {
    const records = [makeRecord("r1", "s1", "13:00", "15:00")];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(120);
  });

  it("counts a confirmed record within the shift", () => {
    const records = [makeRecord("r1", "s1", "13:30", "14:15")];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(45);
  });

  it("ignores an unconfirmed record", () => {
    const records = [makeRecord("r1", "s1", "13:00", "15:00", { confirmed: false })];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(0);
  });

  it("ignores a record with no check-out yet", () => {
    const records = [makeRecord("r1", "s1", "13:00", null)];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(0);
  });

  it("ignores records on a cancelled shift", () => {
    const cancelled = makeShift("s1", "13:00", "15:00", { cancelled: true });
    const records = [makeRecord("r1", "s1", "13:00", "15:00")];
    expect(confirmedServiceMinutes(VOL, records, [cancelled])).toBe(0);
  });

  it("ignores records that belong to other volunteers", () => {
    const records = [
      makeRecord("r1", "s1", "13:00", "15:00", { volunteerId: "vol-ben" }),
      makeRecord("r2", "s1", "13:00", "14:00"),
    ];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(60);
  });

  it("ignores a record whose shift is unknown", () => {
    const records = [makeRecord("r1", "missing", "13:00", "15:00")];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(0);
  });

  it("clamps an early check-in to the shift start", () => {
    const records = [makeRecord("r1", "s1", "12:30", "14:00")];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(60);
  });

  it("clamps a late check-out to the shift end", () => {
    const records = [makeRecord("r1", "s1", "14:00", "16:00")];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(60);
  });

  it("clamps both ends when the record spans the whole shift", () => {
    const records = [makeRecord("r1", "s1", "12:00", "16:00")];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(120);
  });

  it("counts 0 for a record entirely outside its shift window", () => {
    const records = [makeRecord("r1", "s1", "15:00", "16:00")];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(0);
  });

  it("sums records across several shifts", () => {
    const s2 = makeShift("s2", "16:00", "18:00");
    const records = [
      makeRecord("r1", "s1", "13:00", "14:00"),
      makeRecord("r2", "s2", "16:00", "17:30"),
    ];
    expect(confirmedServiceMinutes(VOL, records, [s1, s2])).toBe(150);
  });

  it("doesn't double-count a duplicate record", () => {
    const records = [
      makeRecord("r1", "s1", "13:00", "14:00"),
      makeRecord("r2", "s1", "13:00", "14:00"),
    ];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(60);
  });

  it("merges overlapping records", () => {
    const records = [
      makeRecord("r1", "s1", "13:00", "14:00"),
      makeRecord("r2", "s1", "13:30", "14:30"),
    ];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(90);
  });

  it("adds back-to-back records without a gap or overlap", () => {
    const records = [
      makeRecord("r1", "s1", "13:00", "14:00"),
      makeRecord("r2", "s1", "14:00", "15:00"),
    ];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(120);
  });

  it("floors partial minutes once on the total, not per record", () => {
    const s2 = makeShift("s2", "16:00", "18:00");
    const records = [
      makeRecord("r1", "s1", "13:00:00", "13:30:30"),
      makeRecord("r2", "s2", "16:00:00", "16:30:30"),
    ];
    expect(confirmedServiceMinutes(VOL, records, [s1, s2])).toBe(61);
  });

  it("floors a sub-minute total to 0", () => {
    const records = [makeRecord("r1", "s1", "13:00:00", "13:00:59")];
    expect(confirmedServiceMinutes(VOL, records, [s1])).toBe(0);
  });

  it("counts a confirmed record even if the volunteer isn't assigned to the shift", () => {
    const unassigned = makeShift("s1", "13:00", "15:00", { assignedVolunteerIds: ["vol-ben"] });
    const records = [makeRecord("r1", "s1", "13:00", "14:00")];
    expect(confirmedServiceMinutes(VOL, records, [unassigned])).toBe(60);
  });

  it("doesn't mutate its inputs", () => {
    const records = Object.freeze([
      Object.freeze(makeRecord("r2", "s1", "13:30", "14:30")),
      Object.freeze(makeRecord("r1", "s1", "13:00", "14:00")),
    ]);
    const shifts = Object.freeze([Object.freeze(s1)]);
    const recordsBefore = structuredClone(records);
    const shiftsBefore = structuredClone(shifts);

    confirmedServiceMinutes(VOL, records, shifts);

    expect(records).toEqual(recordsBefore);
    expect(shifts).toEqual(shiftsBefore);
  });
});
