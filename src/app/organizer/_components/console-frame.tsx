import Link from "next/link";
import type { ReactNode } from "react";
import { EventNav, type EventNavItem } from "@/app/organizer/_components/event-nav";
import { EVENT_CATEGORY_LABELS } from "@/lib/domain/event";
import { getEventRepository, getShiftRepository } from "@/lib/repositories";
import { newEventPath, organizerDashboardPath } from "@/lib/routes";

/** One org's events for the console sidebar. Pages load them and pass them to ConsoleFrame. */
export async function loadConsoleEvents(orgId: string): Promise<EventNavItem[]> {
  const [events, shifts] = await Promise.all([
    getEventRepository().listByOrg(orgId),
    getShiftRepository().listAll(),
  ]);
  return events.map((event) => ({
    id: event.id,
    name: event.name,
    categoryLabel: EVENT_CATEGORY_LABELS[event.category],
    activeShiftCount: shifts.filter((s) => s.eventId === event.id && !s.cancelled).length,
  }));
}

/**
 * The events console around one org's page: a link back to that org's dashboard, and that org's
 * events in a card beside the working area. The caller checks that the user manages `orgId`.
 * Synchronous (the page loads the events) so it renders inside any page, including in tests.
 */
export function ConsoleFrame({
  orgId,
  events,
  children,
}: {
  orgId: string;
  /** From loadConsoleEvents(orgId). */
  events: readonly EventNavItem[];
  children: ReactNode;
}) {
  return (
    <>
      <Link
        href={organizerDashboardPath(orgId)}
        className="text-sm font-medium text-[#0f766e] hover:underline"
      >
        ← Dashboard
      </Link>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="self-start rounded-[14px] border border-[#e5e5e0] bg-white p-3">
          <h2 className="mx-2 mt-1 mb-2 text-xs font-semibold tracking-wide text-[#5f5f58] uppercase">
            Events
          </h2>
          <EventNav events={events} newEventHref={newEventPath(orgId)} />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </>
  );
}
