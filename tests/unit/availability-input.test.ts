import { describe, expect, it } from "vitest";
import {
  MAX_WINDOW_DAYS,
  validateAvailabilityInput,
  type AvailabilityInputRaw,
} from "@/lib/domain/availability-input";

function raw(overrides: Partial<AvailabilityInputRaw> = {}): AvailabilityInputRaw {
  return { start: "2026-12-19T14:00:00.000Z", end: "2026-12-19T17:00:00.000Z", ...overrides };
}

function errorsFor(overrides: Partial<AvailabilityInputRaw>) {
  const result = validateAvailabilityInput(raw(overrides));
  if (result.ok) throw new Error("expected the input to be rejected");
  return result.errors;
}

describe("validateAvailabilityInput", () => {
  it("accepts a valid window", () => {
    expect(validateAvailabilityInput(raw())).toEqual({
      ok: true,
      value: { start: "2026-12-19T14:00:00.000Z", end: "2026-12-19T17:00:00.000Z" },
    });
  });

  it("normalizes times with a UTC offset to ISO 8601 UTC", () => {
    expect(
      validateAvailabilityInput({ start: "2026-12-19T09:00-05:00", end: "2026-12-19T12:30-05:00" }),
    ).toEqual({
      ok: true,
      value: { start: "2026-12-19T14:00:00.000Z", end: "2026-12-19T17:30:00.000Z" },
    });
  });

  it.each([undefined, null, "", "   "])("requires both times (%j)", (value) => {
    expect(errorsFor({ start: value, end: value })).toEqual({
      start: "Start time is required.",
      end: "End time is required.",
    });
  });

  it.each(["tomorrow", "2026-12-19T09:00", "2026-13-40T09:00Z", 1765000000000, {}])(
    "rejects a time that is not ISO 8601 with an offset (%j)",
    (value) => {
      expect(errorsFor({ start: value })).toEqual({
        start: "Start time must be a valid date and time.",
      });
    },
  );

  it("rejects an end equal to the start", () => {
    expect(errorsFor({ end: "2026-12-19T14:00:00.000Z" })).toEqual({
      end: "End can't equal start.",
    });
  });

  it("rejects an end before the start", () => {
    expect(errorsFor({ end: "2026-12-19T13:59:00.000Z" })).toEqual({
      end: "End must be after start.",
    });
  });

  it(`accepts a window of exactly ${MAX_WINDOW_DAYS} days and rejects one minute more`, () => {
    expect(validateAvailabilityInput(raw({ end: "2027-01-02T14:00:00.000Z" })).ok).toBe(true);
    expect(errorsFor({ end: "2027-01-02T14:01:00.000Z" })).toEqual({
      end: `A window can be at most ${MAX_WINDOW_DAYS} days long.`,
    });
  });

  it("does not mutate the input", () => {
    const input = raw();
    const copy = { ...input };
    validateAvailabilityInput(input);
    expect(input).toEqual(copy);
  });
});
