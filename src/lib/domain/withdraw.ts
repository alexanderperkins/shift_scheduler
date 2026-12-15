import type { Shift } from "@/lib/domain/shift";

export type WithdrawBlockReason = "unknown-shift" | "not-assigned" | "shift-started" | "checked-in";

export type WithdrawCheck =
  { readonly allowed: true } | { readonly allowed: false; readonly reason: WithdrawBlockReason };

/**
 * Applies the withdraw rules: a volunteer may leave a shift they are on until it starts.
 * Cancelled shifts may be left too. `now` is an ISO 8601 UTC string, injected so callers and tests control the clock.
 */
export function checkWithdraw(
  shift: Shift | null,
  volunteerId: string,
  now: string,
  _hasCheckedIn: boolean,
): WithdrawCheck {
  if (!shift) return { allowed: false, reason: "unknown-shift" };
  if (!shift.assignedVolunteerIds.includes(volunteerId)) {
    return { allowed: false, reason: "not-assigned" };
  }
  if (Date.parse(now) >= Date.parse(shift.start)) {
    return { allowed: false, reason: "shift-started" };
  }
  return { allowed: true };
}
