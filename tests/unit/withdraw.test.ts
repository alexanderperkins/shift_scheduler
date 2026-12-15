import { describe, expect, it } from "vitest";
import type { Shift } from "@/lib/domain/shift";
import { checkWithdraw } from "@/lib/domain/withdraw";

const VOL = "vol-a";
const START = "2026-12-05T13:00:00.000Z";
const BEFORE = "2026-12-05T12:00:00.000Z";

function makeShift(volunteerIds: readonly string[], overrides: Partial<Shift> = {}): Shift {
  return {
    id: "s1",
    eventId: "evt-1",
    start: START,
    end: "2026-12-05T15:00:00.000Z",
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: volunteerIds,
    ...overrides,
  };
}

describe("checkWithdraw", () => {
  it("allows withdrawing from a shift they are on that hasn't started", () => {
    expect(checkWithdraw(makeShift([VOL, "vol-b"]), VOL, BEFORE, false)).toEqual({ allowed: true });
  });

  it("allows withdrawing one millisecond before the shift starts", () => {
    expect(checkWithdraw(makeShift([VOL]), VOL, "2026-12-05T12:59:59.999Z", false)).toEqual({
      allowed: true,
    });
  });

  it.each([
    ["exactly at start", START],
    ["during the shift", "2026-12-05T14:00:00.000Z"],
    ["after the shift ended", "2026-12-05T16:00:00.000Z"],
  ])("blocks withdrawing %s", (_label, now) => {
    expect(checkWithdraw(makeShift([VOL]), VOL, now, false)).toEqual({
      allowed: false,
      reason: "shift-started",
    });
  });

  it("blocks withdrawing when the volunteer is not on the shift", () => {
    expect(checkWithdraw(makeShift(["vol-b"]), VOL, BEFORE, false)).toEqual({
      allowed: false,
      reason: "not-assigned",
    });
  });

  it("blocks withdrawing from a shift that does not exist", () => {
    expect(checkWithdraw(null, VOL, BEFORE, false)).toEqual({
      allowed: false,
      reason: "unknown-shift",
    });
  });

  it("allows withdrawing from a cancelled shift that hasn't started", () => {
    expect(checkWithdraw(makeShift([VOL], { cancelled: true }), VOL, BEFORE, false)).toEqual({
      allowed: true,
    });
  });

  it("reports not-assigned before shift-started", () => {
    expect(checkWithdraw(makeShift(["vol-b"]), VOL, START, false)).toEqual({
      allowed: false,
      reason: "not-assigned",
    });
  });

  it("blocks withdrawing after checking in, even before the shift starts", () => {
    expect(checkWithdraw(makeShift([VOL]), VOL, BEFORE, true)).toEqual({
      allowed: false,
      reason: "checked-in",
    });
  });

  it("reports shift-started before checked-in once the shift has started", () => {
    expect(checkWithdraw(makeShift([VOL]), VOL, START, true)).toEqual({
      allowed: false,
      reason: "shift-started",
    });
  });

  it("does not mutate its input", () => {
    const shift = makeShift([VOL]);
    Object.freeze(shift.assignedVolunteerIds);
    Object.freeze(shift);
    const snapshot = structuredClone(shift);

    checkWithdraw(shift, VOL, BEFORE, false);

    expect(shift).toEqual(snapshot);
  });
});
