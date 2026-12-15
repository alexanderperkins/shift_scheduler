import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";

/**
 * A volunteer's place on a shift, as check-in sees it: whose assignment it is, the shift's window,
 * and that volunteer's attendance record on the shift, if any (at most one per volunteer and shift).
 */
export type CheckInAssignment = {
  readonly volunteerId: string;
  readonly shift: Pick<Shift, "id" | "start" | "end" | "cancelled">;
  readonly attendance: AttendanceRecord | null;
};

export type CheckInBlockReason =
  "not-own-assignment" | "shift-cancelled" | "too-early" | "shift-ended" | "already-checked-in";

export type CheckInCheck =
  { readonly allowed: true } | { readonly allowed: false; readonly reason: CheckInBlockReason };

/** Minutes before a shift's start when check-in opens. */
export const CHECK_IN_OPENS_MINUTES_BEFORE = 15;

const MS_PER_MINUTE = 60_000;

/**
 * Applies the check-in rules: only the volunteer on the assignment, only on a shift that isn't
 * cancelled, from 15 minutes before start until the shift ends (half-open, so not at `end`), and
 * only once. `now` is an ISO 8601 UTC string, injected so callers and tests control the clock.
 */
export function canCheckIn(
  assignment: CheckInAssignment,
  user: Pick<CurrentUser, "id">,
  now: string,
): CheckInCheck {
  const { shift } = assignment;
  if (assignment.volunteerId !== user.id) return { allowed: false, reason: "not-own-assignment" };
  if (shift.cancelled) return { allowed: false, reason: "shift-cancelled" };
  const at = Date.parse(now);
  if (at < Date.parse(shift.start) - CHECK_IN_OPENS_MINUTES_BEFORE * MS_PER_MINUTE) {
    return { allowed: false, reason: "too-early" };
  }
  if (at >= Date.parse(shift.end)) return { allowed: false, reason: "shift-ended" };
  if (assignment.attendance !== null) return { allowed: false, reason: "already-checked-in" };
  return { allowed: true };
}

export type CheckOutBlockReason =
  "not-checked-in" | "not-own-record" | "already-checked-out" | "before-check-in";

export type CheckOutCheck =
  { readonly allowed: true } | { readonly allowed: false; readonly reason: CheckOutBlockReason };

/**
 * Applies the check-out rules: only your own open record, and not before its check-in. A late
 * check-out is allowed; service hours clamp it to the shift's end.
 */
export function canCheckOut(
  record: AttendanceRecord | null,
  user: Pick<CurrentUser, "id">,
  now: string,
): CheckOutCheck {
  if (record === null) return { allowed: false, reason: "not-checked-in" };
  if (record.volunteerId !== user.id) return { allowed: false, reason: "not-own-record" };
  if (record.checkOut !== null) return { allowed: false, reason: "already-checked-out" };
  if (Date.parse(now) < Date.parse(record.checkIn)) {
    return { allowed: false, reason: "before-check-in" };
  }
  return { allowed: true };
}

export type ConfirmBlockReason = "not-checked-out" | "already-confirmed";

export type ConfirmCheck =
  { readonly allowed: true } | { readonly allowed: false; readonly reason: ConfirmBlockReason };

/**
 * Applies the confirm rules: an organizer can confirm a record once, and only after the volunteer
 * checked out, so only complete records count toward hours. The role is checked by the service.
 */
export function canConfirm(record: AttendanceRecord): ConfirmCheck {
  if (record.checkOut === null) return { allowed: false, reason: "not-checked-out" };
  if (record.confirmed) return { allowed: false, reason: "already-confirmed" };
  return { allowed: true };
}
