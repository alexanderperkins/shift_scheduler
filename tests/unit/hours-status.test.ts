import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import { hoursStatus } from "@/lib/domain/hours-status";

const ME = "vol-a";
const SHIFT = "s1";

function record(id: string, overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id,
    volunteerId: ME,
    shiftId: SHIFT,
    checkIn: "2026-12-05T09:00:00.000Z",
    checkOut: "2026-12-05T11:00:00.000Z",
    confirmed: true,
    ...overrides,
  };
}

describe("hoursStatus", () => {
  it("is confirmed when my record on the shift is confirmed and has a check-in and a check-out", () => {
    expect(hoursStatus([record("r1")], ME, SHIFT)).toBe("confirmed");
  });

  it("is pending when my record on the shift is not confirmed yet", () => {
    expect(hoursStatus([record("r1", { confirmed: false })], ME, SHIFT)).toBe("pending");
  });

  it("is pending when my confirmed record has no check-out", () => {
    expect(hoursStatus([record("r1", { checkOut: null })], ME, SHIFT)).toBe("pending");
  });

  it("is not checked in when I have no records at all", () => {
    expect(hoursStatus([], ME, SHIFT)).toBe("not-checked-in");
  });

  it("is not checked in when my only records are on other shifts", () => {
    expect(hoursStatus([record("r1", { shiftId: "other" })], ME, SHIFT)).toBe("not-checked-in");
  });

  it("ignores another volunteer's confirmed record on the same shift", () => {
    const theirs = record("theirs", { volunteerId: "vol-b" });

    expect(hoursStatus([theirs], ME, SHIFT)).toBe("not-checked-in");
    expect(hoursStatus([theirs, record("mine", { confirmed: false })], ME, SHIFT)).toBe("pending");
  });

  it("is confirmed when any one of my records on the shift counts", () => {
    const records = [record("open", { checkOut: null, confirmed: false }), record("done")];

    expect(hoursStatus(records, ME, SHIFT)).toBe("confirmed");
  });

  it("does not mutate its input", () => {
    const records = Object.freeze([Object.freeze(record("r1", { confirmed: false }))]);

    expect(() => hoursStatus(records, ME, SHIFT)).not.toThrow();
    expect(records).toEqual([record("r1", { confirmed: false })]);
  });
});
