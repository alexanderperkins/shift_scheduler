import type { SignupResult, WithdrawResult } from "@/lib/volunteer/signup-service";

type BlockReason = Extract<SignupResult | WithdrawResult, { status: "blocked" }>["reason"];

const BLOCKED: Readonly<Record<BlockReason, string>> = {
  overlap: "This overlaps a shift you're already on.",
  "shift-full": "This shift is full.",
  "shift-cancelled": "This shift was cancelled.",
  "shift-started": "This shift has already started.",
  "already-assigned": "You're already signed up for this shift.",
  "not-assigned": "You aren't signed up for this shift.",
  "checked-in": "You've checked in, so you can't withdraw from this shift.",
};

/** The text shown after a sign-up or withdraw attempt, or null before the first one. */
export function signupResultMessage(result: SignupResult | WithdrawResult | null): string | null {
  if (result === null) return null;
  switch (result.status) {
    case "signed-up":
      return "You're signed up.";
    case "withdrawn":
      return "You've withdrawn from this shift.";
    case "blocked":
      return BLOCKED[result.reason];
    case "forbidden":
      return "Only volunteers of this organization can sign up for its shifts.";
    case "not-found":
      return "This shift no longer exists.";
  }
}
