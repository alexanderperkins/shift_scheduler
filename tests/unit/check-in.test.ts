import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import { canCheckIn, type CheckInAssignment } from "@/lib/domain/check-in";

const VOL = "vol-a";
const USER = { id: VOL };
const START = "2026-12-05T13:00:00.000Z";
const END = "2026-12-05T15:00:00.000Z";

function makeAssignment(overrides: Partial<CheckInAssignment> = {}): CheckInAssignment {
  return {
    volunteerId: VOL,
    shift: { id: "s1", start: START, end: END, cancelled: false },
    attendance: null,
    ...overrides,
  };
}

function makeRecord(overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id: "att-1",
    volunteerId: VOL,
    shiftId: "s1",
    checkIn: "2026-12-05T12:50:00.000Z",
    checkOut: null,
    confirmed: false,
    ...overrides,
  };
}

describe("canCheckIn", () => {
  it("allows checking in to your own assignment exactly 15 minutes before start", () => {
    expect(canCheckIn(makeAssignment(), USER, "2026-12-05T12:45:00.000Z")).toEqual({
      allowed: true,
    });
  });

  it("blocks checking in 16 minutes before start", () => {
    expect(canCheckIn(makeAssignment(), USER, "2026-12-05T12:44:00.000Z")).toEqual({
      allowed: false,
      reason: "too-early",
    });
  });

  it("blocks checking in one millisecond before the window opens", () => {
    expect(canCheckIn(makeAssignment(), USER, "2026-12-05T12:44:59.999Z")).toEqual({
      allowed: false,
      reason: "too-early",
    });
  });

  it.each([
    ["exactly at start", START],
    ["during the shift", "2026-12-05T14:00:00.000Z"],
    ["one millisecond before the end", "2026-12-05T14:59:59.999Z"],
  ])("allows checking in %s", (_label, now) => {
    expect(canCheckIn(makeAssignment(), USER, now)).toEqual({ allowed: true });
  });

  it.each([
    ["exactly at the end", END],
    ["after the shift ended", "2026-12-05T16:00:00.000Z"],
  ])("blocks checking in %s", (_label, now) => {
    expect(canCheckIn(makeAssignment(), USER, now)).toEqual({
      allowed: false,
      reason: "shift-ended",
    });
  });

  it("blocks checking in to another volunteer's assignment", () => {
    expect(
      canCheckIn(makeAssignment({ volunteerId: "vol-b" }), USER, "2026-12-05T13:30:00.000Z"),
    ).toEqual({ allowed: false, reason: "not-own-assignment" });
  });

  it("blocks checking in again while the earlier check-in has no check-out", () => {
    const assignment = makeAssignment({ attendance: makeRecord() });
    expect(canCheckIn(assignment, USER, "2026-12-05T13:30:00.000Z")).toEqual({
      allowed: false,
      reason: "already-checked-in",
    });
  });

  it("blocks checking in again after checking out, since a shift has one record per volunteer", () => {
    const assignment = makeAssignment({
      attendance: makeRecord({ checkOut: "2026-12-05T13:20:00.000Z" }),
    });
    expect(canCheckIn(assignment, USER, "2026-12-05T13:30:00.000Z")).toEqual({
      allowed: false,
      reason: "already-checked-in",
    });
  });

  it("blocks checking in to a cancelled shift", () => {
    const assignment = makeAssignment({
      shift: { id: "s1", start: START, end: END, cancelled: true },
    });
    expect(canCheckIn(assignment, USER, "2026-12-05T13:30:00.000Z")).toEqual({
      allowed: false,
      reason: "shift-cancelled",
    });
  });

  it("reports not-own-assignment before any other reason", () => {
    const assignment = makeAssignment({
      volunteerId: "vol-b",
      shift: { id: "s1", start: START, end: END, cancelled: true },
      attendance: makeRecord({ volunteerId: "vol-b" }),
    });
    expect(canCheckIn(assignment, USER, "2026-12-05T16:00:00.000Z")).toEqual({
      allowed: false,
      reason: "not-own-assignment",
    });
  });

  it("does not mutate its input", () => {
    const assignment = makeAssignment({ attendance: makeRecord() });
    Object.freeze(assignment.shift);
    Object.freeze(assignment.attendance);
    Object.freeze(assignment);
    const snapshot = structuredClone(assignment);

    canCheckIn(assignment, USER, "2026-12-05T13:30:00.000Z");

    expect(assignment).toEqual(snapshot);
  });
});
