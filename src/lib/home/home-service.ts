import { buildHomeSummary, type HomeSummary } from "@/lib/domain/home-summary";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

/** What the home page needs, injected so tests can pass in-memory repositories and a fixed clock. */
export type HomeDeps = {
  readonly user: CurrentUser;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly now: () => Date;
  /** Whether the user has saved availability; null while there is no availability store (#13). */
  readonly hasAvailability: (userId: string) => Promise<boolean | null>;
  /** The display name of an org, or null when it is unknown. Omitted, orgs are shown by id. */
  readonly orgName?: (orgId: string) => Promise<string | null>;
};

/**
 * Loads the signed-in user's home page. Read-only. Events are read only for orgs the user belongs
 * to, and buildHomeSummary keeps only the user's own shifts and their managed orgs' events, so
 * another user's shifts or another org's events never reach the page.
 */
export async function loadHome(deps: HomeDeps): Promise<HomeSummary> {
  const orgIds = [...new Set(deps.user.memberships.map((m) => m.orgId))];
  const [eventLists, shifts, hasAvailability, names] = await Promise.all([
    Promise.all(orgIds.map((orgId) => deps.events.listByOrg(orgId))),
    // All shifts, so a volunteer double-booked across orgs is still counted.
    deps.shifts.listAll(),
    deps.hasAvailability(deps.user.id),
    Promise.all(orgIds.map(async (orgId) => [orgId, await deps.orgName?.(orgId)] as const)),
  ]);
  const orgNames: Record<string, string> = {};
  for (const [orgId, name] of names) if (name) orgNames[orgId] = name;
  return buildHomeSummary({
    user: deps.user,
    events: eventLists.flat(),
    shifts,
    now: deps.now().toISOString(),
    hasAvailability,
    orgNames,
  });
}
