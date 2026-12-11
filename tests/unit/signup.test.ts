import { describe, expect, it } from "vitest";
import type { Shift } from "@/lib/domain/shift";
import { checkSignup } from "@/lib/domain/signup";

const DAY = "2026-12-05";
const VOL = "vol-a";

/** A shift on one fixed UTC day, from "HH:MM" times. Every field is explicit or overridable. */
function makeShift(
  id: string,
  start: string,
  end: string,
  volunteerIds: readonly string[],
  overrides: Partial<Shift> = {},
): Shift {
  return {
    id,
    eventId: "evt-1",
    start: `${DAY}T${start}:00.000Z`,
    end: `${DAY}T${end}:00.000Z`,
    minStaff: 1,
    maxStaff: 5,
    cancelled: false,
    assignedVolunteerIds: volunteerIds,
    ...overrides,
  };
}

describe("checkSignup: allowed", () => {
  it("allows signup when the volunteer has no other shifts", () => {
    const shifts = [makeShift("new", "13:00", "15:00", ["vol-b"])];
    expect(checkSignup(shifts, VOL, "new")).toEqual({ allowed: true });
  });

  it.each([
    ["starts when theirs ends", "15:00", "17:00"],
    ["ends when theirs starts", "11:00", "13:00"],
  ])("allows signup for a back-to-back shift that %s", (_label, start, end) => {
    const shifts = [
      makeShift("mine", "13:00", "15:00", [VOL]),
      makeShift("new", start, end, []),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({ allowed: true });
  });

  it("allows signup when the only overlapping shift they are on is cancelled", () => {
    const shifts = [
      makeShift("mine", "13:00", "15:00", [VOL], { cancelled: true }),
      makeShift("new", "14:00", "16:00", []),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({ allowed: true });
  });

  it("allows signup when a different volunteer is on an overlapping shift", () => {
    const shifts = [
      makeShift("other", "13:00", "15:00", ["vol-b"]),
      makeShift("new", "14:00", "16:00", []),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({ allowed: true });
  });

  it("allows signup when one spot is left", () => {
    const shifts = [makeShift("new", "13:00", "15:00", ["vol-b"], { maxStaff: 2 })];
    expect(checkSignup(shifts, VOL, "new")).toEqual({ allowed: true });
  });
});

describe("checkSignup: blocked by overlap", () => {
  it("blocks signup for a shift that overlaps one they are on and returns its id", () => {
    const shifts = [
      makeShift("mine", "13:00", "15:00", [VOL]),
      makeShift("new", "14:00", "16:00", []),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({
      allowed: false,
      reason: "overlap",
      conflictingShiftIds: ["mine"],
    });
  });

  it("blocks signup for a one-minute overlap", () => {
    const shifts = [
      makeShift("mine", "13:00", "15:00", [VOL]),
      makeShift("new", "14:59", "17:00", []),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({
      allowed: false,
      reason: "overlap",
      conflictingShiftIds: ["mine"],
    });
  });

  it.each([
    ["the new shift is fully inside theirs", ["13:00", "18:00"], ["14:00", "15:00"]],
    ["theirs is fully inside the new shift", ["14:00", "15:00"], ["13:00", "18:00"]],
  ])("blocks signup when %s", (_label, [mineStart, mineEnd], [newStart, newEnd]) => {
    const shifts = [
      makeShift("mine", mineStart, mineEnd, [VOL]),
      makeShift("new", newStart, newEnd, []),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({
      allowed: false,
      reason: "overlap",
      conflictingShiftIds: ["mine"],
    });
  });

  it("blocks signup for a shift with an identical interval", () => {
    const shifts = [
      makeShift("mine", "13:00", "15:00", [VOL]),
      makeShift("new", "13:00", "15:00", []),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({
      allowed: false,
      reason: "overlap",
      conflictingShiftIds: ["mine"],
    });
  });

  it("blocks signup for an overlapping shift in a different event", () => {
    const shifts = [
      makeShift("mine", "13:00", "15:00", [VOL], { eventId: "evt-other" }),
      makeShift("new", "14:00", "16:00", []),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({
      allowed: false,
      reason: "overlap",
      conflictingShiftIds: ["mine"],
    });
  });

  it("lists every conflicting shift id ordered by start then id, whatever the input order", () => {
    const shifts = [
      makeShift("late", "15:00", "17:00", [VOL]),
      makeShift("new", "12:00", "18:00", []),
      makeShift("early-b", "12:00", "13:00", [VOL]),
      makeShift("unrelated", "20:00", "21:00", [VOL]),
      makeShift("early-a", "12:00", "14:00", [VOL]),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({
      allowed: false,
      reason: "overlap",
      conflictingShiftIds: ["early-a", "early-b", "late"],
    });
  });
});

describe("checkSignup: blocked by other rules", () => {
  it("blocks signup for an unknown shift id", () => {
    const shifts = [makeShift("s1", "13:00", "15:00", [])];
    expect(checkSignup(shifts, VOL, "missing")).toEqual({
      allowed: false,
      reason: "unknown-shift",
    });
  });

  it("blocks signup for a cancelled shift", () => {
    const shifts = [makeShift("new", "13:00", "15:00", [], { cancelled: true })];
    expect(checkSignup(shifts, VOL, "new")).toEqual({
      allowed: false,
      reason: "shift-cancelled",
    });
  });

  it("blocks signup when the volunteer is already assigned to the shift", () => {
    const shifts = [makeShift("new", "13:00", "15:00", [VOL])];
    expect(checkSignup(shifts, VOL, "new")).toEqual({
      allowed: false,
      reason: "already-assigned",
    });
  });

  it("blocks signup when the shift is exactly at maxStaff", () => {
    const shifts = [makeShift("new", "13:00", "15:00", ["vol-b", "vol-c"], { maxStaff: 2 })];
    expect(checkSignup(shifts, VOL, "new")).toEqual({ allowed: false, reason: "shift-full" });
  });

  it("blocks signup when the shift is already overstaffed", () => {
    const shifts = [
      makeShift("new", "13:00", "15:00", ["vol-b", "vol-c", "vol-d"], { maxStaff: 2 }),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({ allowed: false, reason: "shift-full" });
  });

  it("blocks signup when maxStaff is 0", () => {
    const shifts = [makeShift("new", "13:00", "15:00", [], { minStaff: 0, maxStaff: 0 })];
    expect(checkSignup(shifts, VOL, "new")).toEqual({ allowed: false, reason: "shift-full" });
  });
});

describe("checkSignup: precedence and purity", () => {
  it("reports cancelled before already-assigned or full", () => {
    const shifts = [makeShift("new", "13:00", "15:00", [VOL], { cancelled: true, maxStaff: 1 })];
    expect(checkSignup(shifts, VOL, "new")).toEqual({
      allowed: false,
      reason: "shift-cancelled",
    });
  });

  it("reports already-assigned before full", () => {
    const shifts = [makeShift("new", "13:00", "15:00", [VOL], { maxStaff: 1 })];
    expect(checkSignup(shifts, VOL, "new")).toEqual({
      allowed: false,
      reason: "already-assigned",
    });
  });

  it("reports full before overlap", () => {
    const shifts = [
      makeShift("mine", "13:00", "15:00", [VOL]),
      makeShift("new", "14:00", "16:00", ["vol-b"], { maxStaff: 1 }),
    ];
    expect(checkSignup(shifts, VOL, "new")).toEqual({ allowed: false, reason: "shift-full" });
  });

  it("does not mutate its input", () => {
    const shifts = [
      makeShift("mine", "13:00", "15:00", [VOL]),
      makeShift("new", "14:00", "16:00", ["vol-b"]),
    ];
    for (const shift of shifts) {
      Object.freeze(shift.assignedVolunteerIds);
      Object.freeze(shift);
    }
    Object.freeze(shifts);
    const snapshot = structuredClone(shifts);

    checkSignup(shifts, VOL, "new");

    expect(shifts).toEqual(snapshot);
  });
});
