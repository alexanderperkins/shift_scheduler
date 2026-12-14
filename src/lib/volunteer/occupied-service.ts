import { occupiedShifts, type OccupiedShift } from "@/lib/domain/occupied-shifts";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

export type OccupiedDeps = {
  readonly user: CurrentUser;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
};

/**
 * The signed-in user's own signed-up shifts, for the availability calendar. Read-only, and always for
 * `user.id`. Shifts come from every org (like the home page), so a shift in any org shows as occupied;
 * event names are read only for orgs the user belongs to.
 */
export async function listMyOccupiedShifts(deps: OccupiedDeps): Promise<OccupiedShift[]> {
  const orgIds = [...new Set(deps.user.memberships.map((m) => m.orgId))];
  const [eventLists, shifts] = await Promise.all([
    Promise.all(orgIds.map((orgId) => deps.events.listByOrg(orgId))),
    deps.shifts.listAll(),
  ]);
  return occupiedShifts(shifts, eventLists.flat(), deps.user.id);
}
