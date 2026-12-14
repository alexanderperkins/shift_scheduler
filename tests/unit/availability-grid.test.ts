import { describe, expect, it } from "vitest";
import {
  daySegments,
  dragSelection,
  minuteLabel,
  offsetToMinute,
  snapMinute,
} from "@/lib/domain/availability-grid";

describe("snapMinute", () => {
  it("keeps minute precision away from the hour and half hour", () => {
    expect(snapMinute(9 * 60 + 13)).toBe(9 * 60 + 13);
    expect(snapMinute(9 * 60 + 47.4)).toBe(9 * 60 + 47);
  });

  it("pulls a time within 4 minutes of :00 or :30 onto it", () => {
    expect(snapMinute(9 * 60 + 3)).toBe(9 * 60);
    expect(snapMinute(9 * 60 + 57)).toBe(10 * 60);
    expect(snapMinute(9 * 60 + 26)).toBe(9 * 60 + 30);
    expect(snapMinute(9 * 60 + 34)).toBe(9 * 60 + 30);
  });

  it("does not snap just outside the radius", () => {
    expect(snapMinute(9 * 60 + 5)).toBe(9 * 60 + 5);
    expect(snapMinute(9 * 60 + 25)).toBe(9 * 60 + 25);
  });

  it("can switch snapping off", () => {
    expect(snapMinute(9 * 60 + 2, { radius: 0 })).toBe(9 * 60 + 2);
  });

  it("clamps to the day", () => {
    expect(snapMinute(-20)).toBe(0);
    expect(snapMinute(1500)).toBe(1440);
    expect(snapMinute(1400, { dayMinutes: 1380 })).toBe(1380);
  });
});

describe("offsetToMinute", () => {
  it("turns a pixel offset into minutes from midnight", () => {
    expect(offsetToMinute(540, 1)).toBe(540);
    expect(offsetToMinute(90, 0.75)).toBe(120);
  });

  it("clamps above and below the day", () => {
    expect(offsetToMinute(-5, 1)).toBe(0);
    expect(offsetToMinute(5000, 1)).toBe(1440);
  });
});

describe("dragSelection", () => {
  it("orders the ends whichever way the drag went, and snaps both", () => {
    expect(dragSelection(11 * 60 + 2, 9 * 60 + 7)).toEqual({ startMinute: 547, endMinute: 660 });
    expect(dragSelection(9 * 60 + 7, 11 * 60 + 2)).toEqual({ startMinute: 547, endMinute: 660 });
  });

  it("is null when the drag covers no time", () => {
    expect(dragSelection(600, 600)).toBeNull();
    expect(dragSelection(601, 599)).toBeNull();
  });
});

describe("daySegments", () => {
  const day = Date.parse("2026-12-21T00:00:00.000Z");
  const next = day + 24 * 3_600_000;
  const w = (id: string, start: string, end: string) => ({
    id,
    start: `2026-12-${start}:00.000Z`,
    end: `2026-12-${end}:00.000Z`,
  });

  it("places windows in the day as minutes from the day's start", () => {
    expect(daySegments([w("a", "21T09:15", "21T12:00")], day, next)).toEqual([
      { id: "a", startMinute: 555, endMinute: 720, continuesBefore: false, continuesAfter: false },
    ]);
  });

  it("clips windows that cross midnight and says which side continues", () => {
    expect(
      daySegments([w("a", "20T22:00", "21T02:00"), w("b", "21T23:00", "22T01:00")], day, next),
    ).toEqual([
      { id: "a", startMinute: 0, endMinute: 120, continuesBefore: true, continuesAfter: false },
      { id: "b", startMinute: 1380, endMinute: 1440, continuesBefore: false, continuesAfter: true },
    ]);
  });

  it("leaves out windows that only touch or miss the day", () => {
    expect(
      daySegments([w("a", "20T20:00", "21T00:00"), w("b", "22T00:00", "22T03:00")], day, next),
    ).toEqual([]);
  });

  it("orders segments by start", () => {
    const segments = daySegments(
      [w("late", "21T15:00", "21T16:00"), w("early", "21T08:00", "21T09:00")],
      day,
      next,
    );
    expect(segments.map((s) => s.id)).toEqual(["early", "late"]);
  });
});

describe("minuteLabel", () => {
  it("formats minutes from midnight as 24-hour HH:MM", () => {
    expect(minuteLabel(0)).toBe("00:00");
    expect(minuteLabel(547)).toBe("09:07");
    expect(minuteLabel(1440)).toBe("24:00");
  });
});
