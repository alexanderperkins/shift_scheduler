import { shiftsOverlap } from "@/lib/domain/conflicts";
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
  const target = shifts.find((shift) => shift.id === shiftId);
  if (!target) return { allowed: false, reason: "unknown-shift" };
  if (target.cancelled) return { allowed: false, reason: "shift-cancelled" };
  if (target.assignedVolunteerIds.includes(volunteerId)) {
    return { allowed: false, reason: "already-assigned" };
  }
  if (target.assignedVolunteerIds.length >= target.maxStaff) {
    return { allowed: false, reason: "shift-full" };
  }

  const conflictingShiftIds = shifts
    .filter(
      (shift) =>
        shift.id !== shiftId &&
        !shift.cancelled &&
        shift.assignedVolunteerIds.includes(volunteerId) &&
        shiftsOverlap(shift, target),
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((shift) => shift.id);
  if (conflictingShiftIds.length > 0) {
    return { allowed: false, reason: "overlap", conflictingShiftIds };
  }
  return { allowed: true };
}
