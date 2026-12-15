import type { CheckInBlockReason, CheckOutBlockReason } from "@/lib/domain/check-in";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { AttendanceRepository } from "@/lib/repositories/attendance-repository";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

/** Everything the volunteer's attendance actions need (issue #18), injected so tests can fake it. */
export type VolunteerAttendanceDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly attendance: AttendanceRepository;
  readonly now: () => Date;
};

type Denied = { readonly status: "forbidden" } | { readonly status: "not-found" };

export type CheckInResult =
  | { readonly status: "checked-in"; readonly shiftId: string }
  | { readonly status: "blocked"; readonly reason: CheckInBlockReason | "not-assigned" }
  | Denied;

export type CheckOutResult =
  | { readonly status: "checked-out"; readonly shiftId: string }
  | { readonly status: "blocked"; readonly reason: CheckOutBlockReason }
  | Denied;

export type HoursCsvResult =
  | { readonly status: "ok"; readonly csv: string; readonly filename: string }
  | { readonly status: "forbidden" };

/** Checks the current user in to a shift of an org they volunteer for, if canCheckIn allows it. */
export async function checkInToShift(
  _deps: VolunteerAttendanceDeps,
  _shiftId: unknown,
): Promise<CheckInResult> {
  throw new Error("not implemented yet");
}

/** Checks the current user out of a shift of an org they volunteer for, if canCheckOut allows it. */
export async function checkOutOfShift(
  _deps: VolunteerAttendanceDeps,
  _shiftId: unknown,
): Promise<CheckOutResult> {
  throw new Error("not implemented yet");
}

/** The current user's own confirmed hours as CSV; any signed-in user, never anyone else's records. */
export async function myHoursCsv(_deps: VolunteerAttendanceDeps): Promise<HoursCsvResult> {
  throw new Error("not implemented yet");
}
