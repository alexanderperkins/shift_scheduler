import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";
import type { StaffingStatus } from "@/lib/domain/staffing-status";

/** A double-booking on a dashboard row. The other shift's details are null when it belongs to another org. */
export type DashboardConflict = {
  readonly volunteerId: string;
  readonly otherShiftId: string | null;
  readonly otherShift: { readonly eventName: string; readonly start: string; readonly end: string } | null;
};

export type DashboardRow = {
  readonly shift: Shift;
  readonly eventName: string;
  readonly status: StaffingStatus;
  readonly conflicts: readonly DashboardConflict[];
};

export type Dashboard = {
  readonly rows: readonly DashboardRow[];
  readonly counts: Readonly<Record<StaffingStatus, number>>;
  /** Volunteers still needed to bring every listed shift up to its minStaff. */
  readonly openSpots: number;
  /** Double-booked (volunteer, shift pair)s that touch at least one listed shift, each counted once. */
  readonly conflictCount: number;
};

export type DashboardInput = {
  /** The org's events. Only their shifts are listed. */
  readonly events: readonly OrgEvent[];
  /** Every shift in every org, so double-bookings across orgs are still caught. */
  readonly shifts: readonly Shift[];
  /** The current time (ISO 8601 UTC). Shifts that ended at or before it are left out. */
  readonly now: string;
  readonly includePast?: boolean;
};

/** Builds the organizer dashboard: upcoming non-cancelled shifts with staffing status and double-bookings. */
export function buildDashboard(_input: DashboardInput): Dashboard {
  throw new Error("not implemented");
}
