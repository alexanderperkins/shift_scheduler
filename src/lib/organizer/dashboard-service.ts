import { buildDashboard, type Dashboard } from "@/lib/domain/dashboard";
import { managedOrgId, type CurrentUser } from "@/lib/domain/permissions";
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
  | { readonly status: "ok"; readonly dashboard: Dashboard }
  | { readonly status: "forbidden" };

/** Loads the dashboard for the org the user organizes. Anyone who organizes no org gets "forbidden". */
export async function loadDashboard(
  deps: DashboardDeps,
  { includePast = false }: { readonly includePast?: boolean } = {},
): Promise<DashboardResult> {
  const orgId = managedOrgId(deps.user);
  if (orgId === null) return { status: "forbidden" };
  // All shifts, not just this org's, so a volunteer double-booked across orgs is still flagged.
  const [events, shifts] = await Promise.all([deps.events.listByOrg(orgId), deps.shifts.listAll()]);
  const dashboard = buildDashboard({ events, shifts, now: deps.now().toISOString(), includePast });
  return { status: "ok", dashboard };
}
