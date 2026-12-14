import { describe, expect, it } from "vitest";
import { signupResultMessage } from "@/lib/volunteer/signup-messages";
import type { SignupResult, WithdrawResult } from "@/lib/volunteer/signup-service";

describe("signupResultMessage", () => {
  it.each<[SignupResult | WithdrawResult, string]>([
    [{ status: "signed-up", shiftId: "s1" }, "You're signed up."],
    [{ status: "withdrawn", shiftId: "s1" }, "You've withdrawn from this shift."],
    [
      { status: "blocked", reason: "overlap", conflictingShiftIds: ["s2"] },
      "This overlaps a shift you're already on.",
    ],
    [{ status: "blocked", reason: "shift-full" }, "This shift is full."],
    [{ status: "blocked", reason: "shift-cancelled" }, "This shift was cancelled."],
    [{ status: "blocked", reason: "shift-started" }, "This shift has already started."],
    [{ status: "blocked", reason: "already-assigned" }, "You're already signed up for this shift."],
    [{ status: "blocked", reason: "not-assigned" }, "You aren't signed up for this shift."],
    [{ status: "forbidden" }, "Only volunteers of this organization can sign up for its shifts."],
    [{ status: "not-found" }, "This shift no longer exists."],
  ])("describes %j", (result, message) => {
    expect(signupResultMessage(result)).toBe(message);
  });

  it("has no message before anything was submitted", () => {
    expect(signupResultMessage(null)).toBeNull();
  });
});
