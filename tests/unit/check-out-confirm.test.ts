import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import { canCheckOut, canConfirm } from "@/lib/domain/check-in";

const VOL = "vol-a";
const USER = { id: VOL };
const CHECK_IN = "2026-12-05T12:50:00.000Z";

function makeRecord(overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id: "att-1",
    volunteerId: VOL,
    shiftId: "s1",
    checkIn: CHECK_IN,
    checkOut: null,
    confirmed: false,
    ...overrides,
  };
}

describe("canCheckOut", () => {
  it("allows checking out of your own open record", () => {
    expect(canCheckOut(makeRecord(), USER, "2026-12-05T15:00:00.000Z")).toEqual({
      allowed: true,
    });
  });

  it("allows checking out at the same moment as the check-in", () => {
    expect(canCheckOut(makeRecord(), USER, CHECK_IN)).toEqual({ allowed: true });
  });

  it("allows a late check-out after the shift ended", () => {
    expect(canCheckOut(makeRecord(), USER, "2026-12-05T20:00:00.000Z")).toEqual({
      allowed: true,
    });
  });

  it("blocks checking out without a check-in", () => {
    expect(canCheckOut(null, USER, "2026-12-05T15:00:00.000Z")).toEqual({
      allowed: false,
      reason: "not-checked-in",
    });
  });

  it("blocks checking out of another volunteer's record", () => {
    expect(
      canCheckOut(makeRecord({ volunteerId: "vol-b" }), USER, "2026-12-05T15:00:00.000Z"),
    ).toEqual({ allowed: false, reason: "not-own-record" });
  });

  it("blocks checking out twice", () => {
    const record = makeRecord({ checkOut: "2026-12-05T14:00:00.000Z" });
    expect(canCheckOut(record, USER, "2026-12-05T15:00:00.000Z")).toEqual({
      allowed: false,
      reason: "already-checked-out",
    });
  });

  it("blocks a check-out before the check-in", () => {
    expect(canCheckOut(makeRecord(), USER, "2026-12-05T12:49:59.999Z")).toEqual({
      allowed: false,
      reason: "before-check-in",
    });
  });
});

describe("canConfirm", () => {
  it("allows confirming a checked-out record", () => {
    expect(canConfirm(makeRecord({ checkOut: "2026-12-05T15:00:00.000Z" }))).toEqual({
      allowed: true,
    });
  });

  it("blocks confirming a record with no check-out", () => {
    expect(canConfirm(makeRecord())).toEqual({ allowed: false, reason: "not-checked-out" });
  });

  it("blocks confirming a record twice", () => {
    const record = makeRecord({ checkOut: "2026-12-05T15:00:00.000Z", confirmed: true });
    expect(canConfirm(record)).toEqual({ allowed: false, reason: "already-confirmed" });
  });
});
