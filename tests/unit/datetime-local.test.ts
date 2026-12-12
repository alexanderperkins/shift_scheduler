import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isoToLocalInput, localInputToIso } from "@/lib/format/datetime-local";

// Date reads process.env.TZ on each call, so a fixed zone keeps these deterministic.
const originalTz = process.env.TZ;
beforeEach(() => {
  process.env.TZ = "America/New_York";
});
afterEach(() => {
  process.env.TZ = originalTz;
});

describe("localInputToIso", () => {
  it("reads a datetime-local value in the local zone and returns ISO 8601 UTC", () => {
    expect(localInputToIso("2026-12-19T09:00")).toBe("2026-12-19T14:00:00.000Z");
  });

  it("returns blank and malformed values unchanged so the validator can report them", () => {
    expect(localInputToIso("")).toBe("");
    expect(localInputToIso("next tuesday")).toBe("next tuesday");
  });
});

describe("isoToLocalInput", () => {
  it("formats a UTC instant as a datetime-local value in the local zone", () => {
    expect(isoToLocalInput("2026-12-19T14:00:00.000Z")).toBe("2026-12-19T09:00");
  });

  it("round-trips with localInputToIso", () => {
    expect(localInputToIso(isoToLocalInput("2026-07-04T23:30:00.000Z"))).toBe(
      "2026-07-04T23:30:00.000Z",
    );
  });
});
