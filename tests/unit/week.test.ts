import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { localDay, minuteToIso, startOfLocalWeek } from "@/lib/format/week";

const originalTz = process.env.TZ;
beforeEach(() => {
  process.env.TZ = "America/New_York";
});
afterEach(() => {
  process.env.TZ = originalTz;
});

describe("startOfLocalWeek", () => {
  it("returns local Monday midnight of the week", () => {
    const monday = startOfLocalWeek(new Date("2026-12-17T15:00:00.000Z")); // a Thursday
    expect(monday.toISOString()).toBe("2026-12-14T05:00:00.000Z");
  });

  it("treats Sunday as the end of the week", () => {
    const monday = startOfLocalWeek(new Date("2026-12-20T15:00:00.000Z"));
    expect(monday.toISOString()).toBe("2026-12-14T05:00:00.000Z");
  });
});

describe("localDay", () => {
  it("gives a local day's bounds, n days after the week start", () => {
    const day = localDay(new Date("2026-12-14T05:00:00.000Z"), 2);
    expect(new Date(day.startMs).toISOString()).toBe("2026-12-16T05:00:00.000Z");
    expect(day.minutes).toBe(1440);
  });

  it("knows a day can be 23 hours long when clocks go forward", () => {
    expect(localDay(new Date("2027-03-08T05:00:00.000Z"), 6).minutes).toBe(23 * 60); // Mar 14
  });
});

describe("minuteToIso", () => {
  it("turns minutes from a local midnight into ISO 8601 UTC", () => {
    const day = localDay(new Date("2026-12-14T05:00:00.000Z"), 0);
    expect(minuteToIso(day, 9 * 60 + 7)).toBe("2026-12-14T14:07:00.000Z");
    expect(minuteToIso(day, 1440)).toBe("2026-12-15T05:00:00.000Z");
  });
});
