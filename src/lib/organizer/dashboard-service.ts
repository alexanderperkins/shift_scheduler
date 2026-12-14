import { buildDashboard, type Dashboard } from "@/lib/domain/dashboard";
import { managedOrgIds, pickManagedOrgId, type CurrentUser } from "@/lib/domain/permissions";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

/** What the dashboard needs, injected so tests can pass in-memory repositories and a fixed clock. */
export type DashboardDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly now: () => Date;
};

export type DashboardResult =
  | {
      readonly status: "ok";
      readonly dashboard: Dashboard;
      /** The org shown. */
      readonly orgId: string;
      /** Every org the user manages, so the page can switch between them. */
      readonly managedOrgIds: readonly string[];
    }
  | { readonly status: "forbidden" };

/**
 * Loads the dashboard for one org the user organizes: `orgId` from the URL (untrusted), or their
 * first managed org when it is missing. An org they don't manage, or none at all, is "forbidden".
 */
export async function loadDashboard(
  deps: DashboardDeps,
  {
    includePast = false,
    orgId: requested,
  }: { readonly includePast?: boolean; readonly orgId?: unknown } = {},
): Promise<DashboardResult> {
  const orgId = pickManagedOrgId(deps.user, requested);
  if (orgId === null) return { status: "forbidden" };
  // All shifts, not just this org's, so a volunteer double-booked across orgs is still flagged.
  const [events, shifts] = await Promise.all([deps.events.listByOrg(orgId), deps.shifts.listAll()]);
  const dashboard = buildDashboard({ events, shifts, now: deps.now().toISOString(), includePast });
  return { status: "ok", dashboard, orgId, managedOrgIds: managedOrgIds(deps.user) };
}
