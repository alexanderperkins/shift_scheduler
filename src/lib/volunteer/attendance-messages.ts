import type { ConfirmAttendanceResult } from "@/lib/organizer/attendance-service";
import type { CheckInResult, CheckOutResult } from "@/lib/volunteer/attendance-service";

type BlockReason = Extract<
  CheckInResult | CheckOutResult | ConfirmAttendanceResult,
  { status: "blocked" }
>["reason"];

const BLOCKED: Readonly<Record<BlockReason, string>> = {
  "not-assigned": "You aren't on this shift.",
  "not-own-assignment": "You can only check in to your own shift.",
  "shift-cancelled": "This shift was cancelled.",
  "too-early": "Check-in opens 15 minutes before the shift starts.",
  "shift-ended": "This shift has ended.",
  "already-checked-in": "You've already checked in to this shift.",
  "not-checked-in": "You haven't checked in to this shift.",
  "not-own-record": "You can only check out of your own shift.",
  "already-checked-out": "You've already checked out.",
  "before-check-in": "You can't check out before you checked in.",
  "not-checked-out": "The volunteer hasn't checked out yet.",
  "already-confirmed": "These hours are already confirmed.",
};

const DENIED = {
  forbidden: "You can't do that for this organization.",
  "not-found": "This shift no longer exists.",
} as const;

/** The line shown after Check in, Check out or Confirm, and whether it worked. */
export function attendanceMessage(
  result: CheckInResult | CheckOutResult | ConfirmAttendanceResult,
): { readonly ok: boolean; readonly message: string } {
  switch (result.status) {
    case "checked-in":
      return { ok: true, message: "You're checked in." };
    case "checked-out":
      return { ok: true, message: "You're checked out. An organizer will confirm your hours." };
    case "confirmed":
      return { ok: true, message: "Hours confirmed." };
    case "blocked":
      return { ok: false, message: BLOCKED[result.reason] };
    case "forbidden":
    case "not-found":
      return { ok: false, message: DENIED[result.status] };
  }
}
