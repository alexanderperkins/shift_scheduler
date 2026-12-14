import { describe, expect, it } from "vitest";
import {
  hasUpcomingAvailability,
  isAvailable,
  planAddWindow,
  type Availability,
  type AvailabilityWindow,
} from "@/lib/domain/availability";

const at = (hhmm: string) => `2026-12-05T${hhmm}:00.000Z`;
const w = (start: string, end: string, volunteerId = "vol-a"): AvailabilityWindow => ({
  volunteerId,
  start: at(start),
  end: at(end),
});
const shift = { start: at("10:00"), end: at("12:00") };

describe("isAvailable", () => {
  it("is true when one window fully covers the shift", () => {
    expect(isAvailable([w("09:00", "13:00")], "vol-a", shift)).toBe(true);
  });

  it("is true when the window matches the shift exactly", () => {
    expect(isAvailable([w("10:00", "12:00")], "vol-a", shift)).toBe(true);
  });

  it.each([
    ["starts before and ends inside", "09:00", "11:00"],
    ["starts inside and ends after", "11:00", "13:00"],
    ["sits inside the shift", "10:30", "11:30"],
    ["is one minute short at the end", "10:00", "11:59"],
  ])("is false when the only window %s", (_label, start, end) => {
    expect(isAvailable([w(start, end)], "vol-a", shift)).toBe(false);
  });

  it.each([
    ["ends when the shift starts", "08:00", "10:00"],
    ["starts when the shift ends", "12:00", "14:00"],
  ])("is false for a back-to-back window that %s", (_label, start, end) => {
    expect(isAvailable([w(start, end)], "vol-a", shift)).toBe(false);
  });

  it("joins touching windows, in any order", () => {
    expect(isAvailable([w("11:00", "12:00"), w("09:00", "11:00")], "vol-a", shift)).toBe(true);
  });

  it("joins overlapping windows", () => {
    expect(isAvailable([w("10:30", "12:00"), w("09:00", "11:00")], "vol-a", shift)).toBe(true);
  });

  it("joins a chain of three windows", () => {
    const windows = [w("11:30", "12:00"), w("10:00", "10:45"), w("10:45", "11:30")];
    expect(isAvailable(windows, "vol-a", shift)).toBe(true);
  });

  it("is false when there is a one-minute gap between windows", () => {
    expect(isAvailable([w("09:00", "10:59"), w("11:00", "12:00")], "vol-a", shift)).toBe(false);
  });

  it("only uses the given volunteer's windows", () => {
    expect(isAvailable([w("09:00", "13:00", "vol-b")], "vol-a", shift)).toBe(false);
    expect(isAvailable([w("09:00", "11:00"), w("11:00", "13:00", "vol-b")], "vol-a", shift)).toBe(
      false,
    );
  });

  it("is false with no windows", () => {
    expect(isAvailable([], "vol-a", shift)).toBe(false);
  });

  it("compares instants, not strings, so other offsets work", () => {
    const window = { volunteerId: "vol-a", start: "2026-12-05T04:00:00-05:00", end: at("13:00") };
    expect(isAvailable([window], "vol-a", shift)).toBe(true);
  });

  it("does not mutate the windows", () => {
    const windows = [w("11:00", "12:00"), w("09:00", "11:00")];
    const copy = structuredClone(windows);
    isAvailable(windows, "vol-a", shift);
    expect(windows).toEqual(copy);
  });
});

describe("planAddWindow", () => {
  const stored = (id: string, start: string, end: string, volunteerId = "vol-a"): Availability => ({
    id,
    ...w(start, end, volunteerId),
  });

  it("saves the window as is when nothing overlaps or touches it", () => {
    const existing = [stored("a1", "08:00", "09:00"), stored("a2", "13:00", "14:00")];
    expect(planAddWindow(existing, w("10:00", "12:00"))).toEqual({
      window: w("10:00", "12:00"),
      absorbedIds: [],
    });
  });

  it("merges with a window it partly overlaps", () => {
    expect(planAddWindow([stored("a1", "09:00", "11:00")], w("10:00", "12:00"))).toEqual({
      window: w("09:00", "12:00"),
      absorbedIds: ["a1"],
    });
  });

  it.each([
    ["ends when the new one starts", "08:00", "10:00", "08:00", "12:00"],
    ["starts when the new one ends", "12:00", "14:00", "10:00", "14:00"],
  ])("merges with a window that %s", (_label, start, end, mergedStart, mergedEnd) => {
    expect(planAddWindow([stored("a1", start, end)], w("10:00", "12:00"))).toEqual({
      window: w(mergedStart, mergedEnd),
      absorbedIds: ["a1"],
    });
  });

  it("does not merge across a one-minute gap", () => {
    expect(
      planAddWindow([stored("a1", "08:00", "09:59")], w("10:00", "12:00")).absorbedIds,
    ).toEqual([]);
  });

  it("swallows every window it bridges, ordered by start", () => {
    const existing = [
      stored("late", "11:30", "13:00"),
      stored("early", "09:00", "10:15"),
      stored("inside", "10:30", "11:00"),
      stored("apart", "15:00", "16:00"),
    ];
    expect(planAddWindow(existing, w("10:00", "12:00"))).toEqual({
      window: w("09:00", "13:00"),
      absorbedIds: ["early", "inside", "late"],
    });
  });

  it("keeps the larger window when the new one is inside a stored one", () => {
    expect(planAddWindow([stored("a1", "09:00", "13:00")], w("10:00", "12:00"))).toEqual({
      window: w("09:00", "13:00"),
      absorbedIds: ["a1"],
    });
  });

  it("follows a chain of stored windows that only touch each other", () => {
    const existing = [stored("a1", "12:00", "13:00"), stored("a2", "13:00", "14:00")];
    expect(planAddWindow(existing, w("10:00", "12:00"))).toEqual({
      window: w("10:00", "14:00"),
      absorbedIds: ["a1", "a2"],
    });
  });

  it("never merges another volunteer's windows", () => {
    expect(planAddWindow([stored("b1", "09:00", "11:00", "vol-b")], w("10:00", "12:00"))).toEqual({
      window: w("10:00", "12:00"),
      absorbedIds: [],
    });
  });

  it("returns UTC times even when the inputs use other offsets", () => {
    const existing = [
      { id: "a1", volunteerId: "vol-a", start: "2026-12-05T04:00:00-05:00", end: at("11:00") },
    ];
    expect(planAddWindow(existing, w("10:00", "12:00")).window).toEqual(w("09:00", "12:00"));
  });

  it("does not mutate its inputs", () => {
    const existing = [stored("a1", "09:00", "11:00")];
    const added = w("10:00", "12:00");
    const copies = structuredClone({ existing, added });
    planAddWindow(existing, added);
    expect({ existing, added }).toEqual(copies);
  });
});

describe("hasUpcomingAvailability", () => {
  const now = at("12:00");

  it("is true when one of the volunteer's windows ends after now", () => {
    expect(hasUpcomingAvailability([w("08:00", "09:00"), w("11:00", "12:01")], "vol-a", now)).toBe(
      true,
    );
  });

  it("is true for a window that is still to come", () => {
    expect(hasUpcomingAvailability([w("13:00", "14:00")], "vol-a", now)).toBe(true);
  });

  it("is false when every window ended at or before now", () => {
    expect(hasUpcomingAvailability([w("08:00", "09:00"), w("11:00", "12:00")], "vol-a", now)).toBe(
      false,
    );
  });

  it("ignores other volunteers' windows", () => {
    expect(hasUpcomingAvailability([w("13:00", "14:00", "vol-b")], "vol-a", now)).toBe(false);
  });

  it("is false with no windows", () => {
    expect(hasUpcomingAvailability([], "vol-a", now)).toBe(false);
  });
});
