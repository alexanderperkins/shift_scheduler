import { describe, expect, it } from "vitest";
import { isAvailable, type AvailabilityWindow } from "@/lib/domain/availability";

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
