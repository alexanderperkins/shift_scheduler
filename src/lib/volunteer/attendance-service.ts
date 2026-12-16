import { ForbiddenError, requireRole } from "@/lib/auth/require-role";
import type { CheckInBlockReason, CheckOutBlockReason } from "@/lib/domain/check-in";
import { hoursCsv, type HoursCsvShift } from "@/lib/domain/hours-csv";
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

const FORBIDDEN = { status: "forbidden" } as const;
const NOT_FOUND = { status: "not-found" } as const;

/**
 * Validates the untrusted shift id, then checks with requireRole that the current user is a VOLUNTEER
 * of the org stored on the shift's event. The volunteer is always the current user.
 */
async function authorize(
  deps: VolunteerAttendanceDeps,
  shiftId: unknown,
): Promise<{ readonly shiftId: string; readonly volunteerId: string } | Denied> {
  if (typeof shiftId !== "string" || shiftId === "") return NOT_FOUND;
  const shift = await deps.shifts.get(shiftId);
  if (!shift) return NOT_FOUND;
  const event = await deps.events.get(shift.eventId);
  if (!event) return NOT_FOUND;
  try {
    const user = await requireRole(event.orgId, ["VOLUNTEER"], async () => deps.user);
    return { shiftId: shift.id, volunteerId: user.id };
  } catch (error) {
    if (error instanceof ForbiddenError) return FORBIDDEN;
    throw error;
  }
}

/** Checks the current user in to a shift of an org they volunteer for, if canCheckIn allows it. */
export async function checkInToShift(
  deps: VolunteerAttendanceDeps,
  shiftId: unknown,
): Promise<CheckInResult> {
  const auth = await authorize(deps, shiftId);
  if ("status" in auth) return auth;
  const check = await deps.attendance.checkIn(
    auth.shiftId,
    auth.volunteerId,
    deps.now().toISOString(),
  );
  if (check.allowed) return { status: "checked-in", shiftId: auth.shiftId };
  if (check.reason === "unknown-shift") return NOT_FOUND;
  return { status: "blocked", reason: check.reason };
}

/** Checks the current user out of a shift of an org they volunteer for, if canCheckOut allows it. */
export async function checkOutOfShift(
  deps: VolunteerAttendanceDeps,
  shiftId: unknown,
): Promise<CheckOutResult> {
  const auth = await authorize(deps, shiftId);
  if ("status" in auth) return auth;
  const check = await deps.attendance.checkOut(
    auth.shiftId,
    auth.volunteerId,
    deps.now().toISOString(),
  );
  return check.allowed
    ? { status: "checked-out", shiftId: auth.shiftId }
    : { status: "blocked", reason: check.reason };
}

/** The current user's own confirmed hours as CSV; any signed-in user, never anyone else's records. */
export async function myHoursCsv(deps: VolunteerAttendanceDeps): Promise<HoursCsvResult> {
  const { user } = deps;
  if (!user) return FORBIDDEN;
  const records = await deps.attendance.listByVolunteer(user.id);
  const shiftIds = [...new Set(records.map((record) => record.shiftId))];
  const shifts = await Promise.all(shiftIds.map((id) => deps.shifts.get(id)));
  const eventIds = [...new Set(shifts.flatMap((shift) => (shift ? [shift.eventId] : [])))];
  const events = await Promise.all(eventIds.map((id) => deps.events.get(id)));
  const eventNames = new Map(events.flatMap((event) => (event ? [[event.id, event.name]] : [])));
  const rows: HoursCsvShift[] = shifts.flatMap((shift) =>
    shift
      ? [
          {
            id: shift.id,
            start: shift.start,
            end: shift.end,
            cancelled: shift.cancelled,
            eventName: eventNames.get(shift.eventId) ?? "",
          },
        ]
      : [],
  );
  return { status: "ok", filename: "service-hours.csv", csv: hoursCsv(user.id, records, rows) };
}
