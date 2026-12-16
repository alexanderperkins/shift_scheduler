import { describe, expect, it } from "vitest";
import { attendanceMessage } from "@/lib/volunteer/attendance-messages";

describe("attendanceMessage", () => {
  it.each([
    [{ status: "checked-in", shiftId: "s1" } as const, "You're checked in."],
    [
      { status: "checked-out", shiftId: "s1" } as const,
      "You're checked out. An organizer will confirm your hours.",
    ],
    [{ status: "confirmed" } as const, "Hours confirmed."],
  ])("reports success for %o", (result, message) => {
    expect(attendanceMessage(result)).toEqual({ ok: true, message });
  });

  it.each([
    ["too-early", "Check-in opens 15 minutes before the shift starts."],
    ["already-checked-out", "You've already checked out."],
    ["not-checked-out", "The volunteer hasn't checked out yet."],
  ] as const)("explains a %s block", (reason, message) => {
    expect(attendanceMessage({ status: "blocked", reason })).toEqual({ ok: false, message });
  });

  it("explains forbidden and not-found without detail", () => {
    expect(attendanceMessage({ status: "forbidden" })).toEqual({
      ok: false,
      message: "You can't do that for this organization.",
    });
    expect(attendanceMessage({ status: "not-found" }).ok).toBe(false);
  });
});
