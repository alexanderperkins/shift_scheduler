import { parseBrowseFilters, type BrowseFilters } from "@/lib/domain/browse-filters";
import { browseEvents, type BrowseEvent } from "@/lib/domain/browse-events";
import { volunteerOrgIds, type CurrentUser } from "@/lib/domain/permissions";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

export type BrowseDeps = {
  readonly user: CurrentUser | null;
  readonly events: Pick<EventRepository, "listPublished">;
  readonly shifts: Pick<ShiftRepository, "listByEvent">;
  /** ISO 8601 UTC. */
  readonly now: string;
};

export type BrowseResult =
  | { readonly status: "volunteers-only" }
  | {
      readonly status: "ok";
      readonly filters: BrowseFilters;
      readonly events: readonly BrowseEvent[];
    };

/**
 * Browse events (#21): the PUBLISHED events of the orgs where the signed-in user is a VOLUNTEER,
 * filtered by the URL's `category` and `q` (untrusted, validated here), each with its upcoming
 * shifts and open spots. Read-only: signing up stays on the volunteer shifts page.
 */
export async function loadBrowseEvents(
  deps: BrowseDeps,
  query: { category?: unknown; q?: unknown },
): Promise<BrowseResult> {
  const orgIds = volunteerOrgIds(deps.user);
  if (orgIds.length === 0) return { status: "volunteers-only" };

  const filters = parseBrowseFilters(query);
  const events = await deps.events.listPublished({ orgIds, ...filters });
  const shifts = (
    await Promise.all(events.map((event) => deps.shifts.listByEvent(event.id)))
  ).flat();
  return { status: "ok", filters, events: browseEvents(events, shifts, deps.now) };
}
