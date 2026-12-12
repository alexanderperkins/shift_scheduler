import type { Shift } from "@/lib/domain/shift";
import { shiftDisplayStatus, type ShiftDisplayStatus } from "@/lib/domain/staffing-status";

export type StaffingSummary = Readonly<Record<ShiftDisplayStatus, number>> & {
  /** Volunteers still needed to bring every non-cancelled shift up to its minStaff. */
  readonly openSpots: number;
};

/** Counts shifts by display status and totals the open spots, for the organizer's stats row. */
export function summarizeStaffing(shifts: readonly Shift[]): StaffingSummary {
  const counts: Record<ShiftDisplayStatus, number> = {
    understaffed: 0,
    covered: 0,
    overstaffed: 0,
    cancelled: 0,
  };
  let openSpots = 0;
  for (const shift of shifts) {
    counts[shiftDisplayStatus(shift)] += 1;
    if (!shift.cancelled) {
      openSpots += Math.max(0, shift.minStaff - shift.assignedVolunteerIds.length);
    }
  }
  return { ...counts, openSpots };
}
