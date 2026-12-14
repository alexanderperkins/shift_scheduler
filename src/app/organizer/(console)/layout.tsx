import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteNav } from "@/app/_components/site-nav";
import { EventNav, type EventNavItem } from "@/app/organizer/_components/event-nav";
import { NoAccess } from "@/app/organizer/_components/no-access";
import { getCurrentUser } from "@/lib/auth/current-user";
import { EVENT_CATEGORY_LABELS } from "@/lib/domain/event";
import { managedOrgId } from "@/lib/domain/permissions";
import { getEventRepository, getShiftRepository } from "@/lib/repositories";
import { ORGANIZER_DASHBOARD_PATH } from "@/lib/routes";

// The events list comes from the current user and the database, so never prerender.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manage events · Event Shift Scheduler",
};

async function sidebarEvents(orgId: string): Promise<EventNavItem[]> {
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
 * The events console shell, in the home page's light style: the site nav on top, then the org's events
 * in a card beside the working area. `home-theme` (globals.css) points the ops components' colors at the
 * home palette.
 */
export default async function OrganizerLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  const orgId = managedOrgId(user);
  const events = orgId ? await sidebarEvents(orgId) : [];

  return (
    <div className="home-theme flex min-h-screen flex-1 flex-col bg-[#f6f6f3] font-sans text-sm text-[#1a1a1a]">
      {user && <SiteNav userName={user.name} />}
      <div className="mx-auto box-border w-full max-w-[1200px] px-6 pt-6 pb-14">
        {orgId ? (
          <>
            <Link
              href={ORGANIZER_DASHBOARD_PATH}
              className="text-sm font-medium text-[#0f766e] hover:underline"
            >
              ← Dashboard
            </Link>
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[240px_minmax(0,1fr)]">
              <aside className="self-start rounded-[14px] border border-[#e5e5e0] bg-white p-3">
                <h2 className="mx-2 mt-1 mb-2 text-xs font-semibold tracking-wide text-[#5f5f58] uppercase">
                  Events
                </h2>
                <EventNav events={events} />
              </aside>
              <main className="min-w-0">{children}</main>
            </div>
          </>
        ) : (
          <main>
            <NoAccess />
          </main>
        )}
      </div>
    </div>
  );
}
