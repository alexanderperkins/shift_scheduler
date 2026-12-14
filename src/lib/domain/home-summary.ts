import type { OrgEvent } from "@/lib/domain/event";
import type { CurrentUser, Role } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";

export type HomeSummaryInput = {
  readonly user: CurrentUser;
  /** Events of the orgs the user belongs to. Events of other orgs are ignored. */
  readonly events: readonly OrgEvent[];
  /** Every shift in every org, so double-bookings across orgs are still counted. */
  readonly shifts: readonly Shift[];
  /** The current time (ISO 8601 UTC). Shifts that ended at or before it are left out. */
  readonly now: string;
  /** Whether the user has saved availability; null when it can't be known yet (#13). */
  readonly hasAvailability: boolean | null;
  /** How many of the user's upcoming shifts to show. Default 3. */
  readonly upcomingLimit?: number;
};

export type ManagedEventSummary = {
  readonly id: string;
  readonly name: string;
  /** Start of the event's next non-cancelled shift. */
  readonly nextStart: string;
  readonly understaffedCount: number;
  readonly conflictCount: number;
};

export type ManagedOrgSummary = {
  readonly orgId: string;
  readonly role: Extract<Role, "ORGANIZER" | "ORG_ADMIN">;
  readonly events: readonly ManagedEventSummary[];
  readonly understaffedCount: number;
  readonly conflictCount: number;
};

export type UpcomingShift = {
  readonly shiftId: string;
  readonly eventId: string;
  readonly eventName: string;
  readonly start: string;
  readonly end: string;
  readonly address: string | null;
};

export type HomeSummary = {
  /** null when the user manages no org, so the section is hidden. */
  readonly managedOrgs: readonly ManagedOrgSummary[] | null;
  /** null when the user volunteers in no org, so the section is hidden. */
  readonly upcomingShifts: readonly UpcomingShift[] | null;
  readonly showAvailabilityPrompt: boolean;
  readonly managesAnyOrg: boolean;
  /** True when the user belongs to no org at all. */
  readonly isEmpty: boolean;
};

/** Builds the signed-in user's home page from their memberships. Not implemented yet (TDD red). */
export function buildHomeSummary(input: HomeSummaryInput): HomeSummary {
  void input;
  throw new Error("buildHomeSummary is not implemented yet");
}
