import type { Shift } from "@/lib/domain/shift";

export type WithdrawBlockReason = "unknown-shift" | "not-assigned" | "shift-started";

export type WithdrawCheck =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: WithdrawBlockReason };

/** Applies the withdraw rules. `now` is an ISO 8601 UTC string, injected so callers and tests control the clock. */
export function checkWithdraw(shift: Shift | null, volunteerId: string, now: string): WithdrawCheck {
  throw new Error(`not implemented: checkWithdraw(${shift?.id}, ${volunteerId}, ${now})`);
}
