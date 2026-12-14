import { myShiftRows, type MyShiftRow } from "@/lib/domain/my-shifts";
import type { OrgEvent } from "@/lib/domain/event";
import { canVolunteerIn, volunteerOrgIds, type CurrentUser } from "@/lib/domain/permissions";
import type { AttendanceRepository } from "@/lib/repositories/attendance-repository";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

/** What My Shifts needs, injected so tests can pass in-memory repositories and a fixed clock. */
export type MyShiftsDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly attendance: AttendanceRepository;
  readonly now: () => Date;
};

export type MyShiftsResult =
  { readonly status: "ok"; readonly rows: MyShiftRow[] } | { readonly status: "forbidden" };

/**
 * The current user's own shifts, checked on the server: only a VOLUNTEER of some org gets them, and
 * only shifts on events of orgs they volunteer in. Always reads by the current user's id, never an id
 * from the request.
 */
export async function loadMyShifts(deps: MyShiftsDeps): Promise<MyShiftsResult> {
  const { user } = deps;
  if (!user || volunteerOrgIds(user).length === 0) return { status: "forbidden" };

  const [shifts, attendance] = await Promise.all([
    deps.shifts.listByVolunteer(user.id),
    deps.attendance.listByVolunteer(user.id),
  ]);
  const eventIds = [...new Set(shifts.map((shift) => shift.eventId))];
  const events = (await Promise.all(eventIds.map((id) => deps.events.get(id)))).filter(
    (event): event is OrgEvent => event !== null && canVolunteerIn(user, event.orgId),
  );

  const rows = myShiftRows({
    shifts,
    events,
    attendance,
    volunteerId: user.id,
    now: deps.now().toISOString(),
  });
  return { status: "ok", rows };
}
