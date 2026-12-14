import { byStartThenId, shiftsOverlap } from "@/lib/domain/conflicts";
import type { Shift } from "@/lib/domain/shift";

export type SignupBlockReason =
  | "unknown-shift"
  | "shift-cancelled"
  | "shift-started"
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

/** IDs of the volunteer's other non-cancelled shifts, in any event, that overlap `target`, ordered by start then id. */
function overlappingShiftIds(
  shifts: readonly Shift[],
  volunteerId: string,
  target: Shift,
): string[] {
  return shifts
    .filter(
      (shift) =>
        shift.id !== target.id &&
        !shift.cancelled &&
        shift.assignedVolunteerIds.includes(volunteerId) &&
        shiftsOverlap(shift, target),
    )
    .sort(byStartThenId)
    .map((shift) => shift.id);
}

/**
 * Applies the PRD volunteer signup rules to signing `volunteerId` up for `shiftId` at `now` (ISO 8601 UTC).
 * Assumes valid shifts (validated at the boundary).
 */
export function checkSignup(
  shifts: readonly Shift[],
  volunteerId: string,
  shiftId: string,
  now: string,
): SignupCheck {
  const target = shifts.find((shift) => shift.id === shiftId);
  if (!target) return { allowed: false, reason: "unknown-shift" };
  if (target.cancelled) return { allowed: false, reason: "shift-cancelled" };
  if (Date.parse(now) >= Date.parse(target.start)) {
    return { allowed: false, reason: "shift-started" };
  }
  if (target.assignedVolunteerIds.includes(volunteerId)) {
    return { allowed: false, reason: "already-assigned" };
  }
  if (target.assignedVolunteerIds.length >= target.maxStaff) {
    return { allowed: false, reason: "shift-full" };
  }

  const conflictingShiftIds = overlappingShiftIds(shifts, volunteerId, target);
  if (conflictingShiftIds.length > 0) {
    return { allowed: false, reason: "overlap", conflictingShiftIds };
  }
  return { allowed: true };
}
