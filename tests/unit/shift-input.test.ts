import { describe, expect, it } from "vitest";
import { validateShiftInput, type ShiftInputRaw } from "@/lib/domain/shift-input";

/** A valid raw input, as the form boundary sends it. Override one field per test. */
function raw(overrides: Partial<ShiftInputRaw> = {}): ShiftInputRaw {
  return {
    start: "2026-12-19T14:00:00.000Z",
    end: "2026-12-19T17:00:00.000Z",
    minStaff: "2",
    maxStaff: "4",
    ...overrides,
  };
}

function errorsFor(overrides: Partial<ShiftInputRaw>) {
  const result = validateShiftInput(raw(overrides));
  if (result.ok) throw new Error("expected the input to be rejected");
  return result.errors;
}

describe("validateShiftInput: valid input", () => {
  it("accepts a valid shift and returns typed values", () => {
    expect(validateShiftInput(raw())).toEqual({
      ok: true,
      value: {
        start: "2026-12-19T14:00:00.000Z",
        end: "2026-12-19T17:00:00.000Z",
        minStaff: 2,
        maxStaff: 4,
      },
    });
  });

  it("normalizes times with a UTC offset to ISO 8601 UTC", () => {
    const result = validateShiftInput(
      raw({ start: "2026-12-19T09:00-05:00", end: "2026-12-19T12:30-05:00" }),
    );

    expect(result).toMatchObject({
      ok: true,
      value: { start: "2026-12-19T14:00:00.000Z", end: "2026-12-19T17:30:00.000Z" },
    });
  });

  it("accepts minStaff = 0", () => {
    expect(validateShiftInput(raw({ minStaff: "0" }))).toMatchObject({
      ok: true,
      value: { minStaff: 0 },
    });
  });

  it("accepts minStaff = maxStaff", () => {
    expect(validateShiftInput(raw({ minStaff: "3", maxStaff: "3" }))).toMatchObject({
      ok: true,
      value: { minStaff: 3, maxStaff: 3 },
    });
  });

  it("accepts staff counts given as numbers", () => {
    expect(validateShiftInput(raw({ minStaff: 1, maxStaff: 5 }))).toMatchObject({
      ok: true,
      value: { minStaff: 1, maxStaff: 5 },
    });
  });

  it("accepts an end one minute after start", () => {
    expect(validateShiftInput(raw({ end: "2026-12-19T14:01:00.000Z" })).ok).toBe(true);
  });
});

describe("validateShiftInput: time rules (end > start)", () => {
  it("rejects end equal to start", () => {
    expect(errorsFor({ end: "2026-12-19T14:00:00.000Z" })).toEqual({
      end: "End can't equal start.",
    });
  });

  it("rejects end before start", () => {
    expect(errorsFor({ end: "2026-12-19T13:00:00.000Z" })).toEqual({
      end: "End must be after start.",
    });
  });

  it("compares instants, not clock times, when offsets differ", () => {
    // 09:00-05:00 is 14:00Z, so an end of 14:00Z equals the start.
    expect(errorsFor({ start: "2026-12-19T09:00-05:00", end: "2026-12-19T14:00Z" })).toEqual({
      end: "End can't equal start.",
    });
  });

  it("rejects a time that is not a date", () => {
    expect(errorsFor({ start: "tomorrow morning" })).toEqual({
      start: "Start time must be a valid date and time.",
    });
  });

  it("rejects a time without a UTC offset, since its instant is ambiguous", () => {
    expect(errorsFor({ end: "2026-12-19T17:00" })).toEqual({
      end: "End time must be a valid date and time.",
    });
  });
});

describe("validateShiftInput: staffing rules (0 ≤ minStaff ≤ maxStaff)", () => {
  it("rejects minStaff > maxStaff on the maxStaff field", () => {
    expect(errorsFor({ minStaff: "5", maxStaff: "4" })).toEqual({
      maxStaff: "Max staff must be at least min staff (5).",
    });
  });

  it("rejects a negative minStaff", () => {
    expect(errorsFor({ minStaff: "-1" })).toEqual({ minStaff: "Min staff can't be negative." });
  });

  it("rejects a negative maxStaff", () => {
    expect(errorsFor({ minStaff: "0", maxStaff: "-2" })).toEqual({
      maxStaff: "Max staff can't be negative.",
    });
  });

  it("rejects a fractional staff count", () => {
    expect(errorsFor({ minStaff: "1.5" })).toEqual({
      minStaff: "Min staff must be a whole number.",
    });
  });

  it("rejects a staff count that is not a number", () => {
    expect(errorsFor({ maxStaff: "lots" })).toEqual({
      maxStaff: "Max staff must be a whole number.",
    });
  });

  it("rejects a staff count above the limit", () => {
    expect(errorsFor({ maxStaff: "1001" })).toEqual({
      maxStaff: "Max staff can't be more than 1000.",
    });
  });
});

describe("validateShiftInput: required fields", () => {
  it.each([
    ["start", "Start time is required."],
    ["end", "End time is required."],
    ["minStaff", "Min staff is required."],
    ["maxStaff", "Max staff is required."],
  ] as const)("rejects a missing %s", (field, message) => {
    const input: Partial<ShiftInputRaw> = raw();
    delete input[field];

    const result = validateShiftInput(input);

    expect(result).toEqual({ ok: false, errors: { [field]: message } });
  });

  it("treats blank strings as missing", () => {
    expect(errorsFor({ start: "  ", minStaff: "" })).toEqual({
      start: "Start time is required.",
      minStaff: "Min staff is required.",
    });
  });

  it("reports every missing field at once", () => {
    expect(validateShiftInput({})).toEqual({
      ok: false,
      errors: {
        start: "Start time is required.",
        end: "End time is required.",
        minStaff: "Min staff is required.",
        maxStaff: "Max staff is required.",
      },
    });
  });

  it("rejects values of the wrong type", () => {
    expect(errorsFor({ start: 42, minStaff: true })).toEqual({
      start: "Start time must be a valid date and time.",
      minStaff: "Min staff must be a whole number.",
    });
  });

  it("does not compare start and end when one of them is invalid", () => {
    expect(errorsFor({ start: "nope", end: "2026-12-19T13:00:00.000Z" })).toEqual({
      start: "Start time must be a valid date and time.",
    });
  });

  it("does not mutate its input", () => {
    const input = Object.freeze(raw());

    expect(() => validateShiftInput(input)).not.toThrow();
  });
});
