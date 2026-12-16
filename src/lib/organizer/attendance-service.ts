import { ForbiddenError, requireRole } from "@/lib/auth/require-role";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { ConfirmBlockReason } from "@/lib/domain/check-in";
import { EVENT_MANAGER_ROLES, type CurrentUser } from "@/lib/domain/permissions";
import type { AttendanceRepository } from "@/lib/repositories/attendance-repository";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

/** Everything the organizer's attendance view and confirm need (issue #18), injected so tests can fake it. */
export type OrganizerAttendanceDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly attendance: AttendanceRepository;
  readonly now: () => Date;
};

type Denied = { readonly status: "forbidden" } | { readonly status: "not-found" };

export type EventAttendanceResult =
  { readonly status: "ok"; readonly records: readonly AttendanceRecord[] } | Denied;

export type ConfirmAttendanceResult =
  | { readonly status: "confirmed" }
  | { readonly status: "blocked"; readonly reason: ConfirmBlockReason }
  | Denied;

const FORBIDDEN = { status: "forbidden" } as const;
const NOT_FOUND = { status: "not-found" } as const;

/** Loads the event and checks with requireRole, against the org stored on it, that the user manages it. */
async function authorizeEvent(
  deps: OrganizerAttendanceDeps,
  eventId: unknown,
): Promise<{ readonly eventId: string; readonly user: CurrentUser } | Denied> {
  if (typeof eventId !== "string" || eventId === "") return NOT_FOUND;
  const event = await deps.events.get(eventId);
  if (!event) return NOT_FOUND;
  try {
    const user = await requireRole(event.orgId, EVENT_MANAGER_ROLES, async () => deps.user);
    return { eventId: event.id, user };
  } catch (error) {
    if (error instanceof ForbiddenError) return FORBIDDEN;
    throw error;
  }
}

/** The attendance records on an event's shifts, for that org's organizers and admins only. */
export async function listEventAttendance(
  deps: OrganizerAttendanceDeps,
  eventId: unknown,
): Promise<EventAttendanceResult> {
  const auth = await authorizeEvent(deps, eventId);
  if ("status" in auth) return auth;
  const shifts = await deps.shifts.listByEvent(auth.eventId);
  const records = await deps.attendance.listByShifts(shifts.map((shift) => shift.id));
  return { status: "ok", records };
}

/** Confirms a checked-out record, for an organizer or admin of the org stored on its shift's event. */
export async function confirmAttendance(
  deps: OrganizerAttendanceDeps,
  recordId: unknown,
): Promise<ConfirmAttendanceResult> {
  if (typeof recordId !== "string" || recordId === "") return NOT_FOUND;
  const record = await deps.attendance.get(recordId);
  if (!record) return NOT_FOUND;
  const shift = await deps.shifts.get(record.shiftId);
  if (!shift) return NOT_FOUND;
  const auth = await authorizeEvent(deps, shift.eventId);
  if ("status" in auth) return auth;
  const check = await deps.attendance.confirm(record.id, auth.user.id, deps.now().toISOString());
  if (check.allowed) return { status: "confirmed" };
  return check.reason === "unknown-record"
    ? NOT_FOUND
    : { status: "blocked", reason: check.reason };
}
