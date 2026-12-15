import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { ConfirmBlockReason } from "@/lib/domain/check-in";
import type { CurrentUser } from "@/lib/domain/permissions";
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

/** The attendance records on an event's shifts, for that org's organizers and admins only. */
export async function listEventAttendance(
  _deps: OrganizerAttendanceDeps,
  _eventId: unknown,
): Promise<EventAttendanceResult> {
  throw new Error("not implemented yet");
}

/** Confirms a checked-out record, for an organizer or admin of the org stored on its shift's event. */
export async function confirmAttendance(
  _deps: OrganizerAttendanceDeps,
  _recordId: unknown,
): Promise<ConfirmAttendanceResult> {
  throw new Error("not implemented yet");
}
