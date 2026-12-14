import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";

/** What the volunteer shifts page shows for one shift. Deliberately has no list of other volunteers. */
export type VolunteerShiftRow = {
  readonly shiftId: string;
  readonly eventName: string;
  readonly start: string;
  readonly end: string;
  readonly spotsLeft: number;
  readonly mine: boolean;
  readonly started: boolean;
};

export function volunteerShiftRows(
  shifts: readonly Shift[],
  events: readonly OrgEvent[],
  volunteerId: string,
  now: string,
): VolunteerShiftRow[] {
  throw new Error(`not implemented: volunteerShiftRows(${shifts.length}, ${events.length}, ${volunteerId}, ${now})`);
}
