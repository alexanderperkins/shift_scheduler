import type { Shift } from "@/lib/domain/shift";

export type SignupBlockReason =
  | "unknown-shift"
  | "shift-cancelled"
  | "already-assigned"
  | "shift-full"
  | "overlap";

export type SignupCheck =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: Exclude<SignupBlockReason, "overlap"> }
  | {
      readonly allowed: false;
      readonly reason: "overlap";
      readonly conflictingShiftIds: readonly string[];
    };

/** Applies the PRD volunteer signup rules to signing `volunteerId` up for `shiftId`. Assumes valid shifts (validated at the boundary). */
export function checkSignup(
  shifts: readonly Shift[],
  volunteerId: string,
  shiftId: string,
): SignupCheck {
  void shifts;
  void volunteerId;
  void shiftId;
  throw new Error("not implemented");
}
