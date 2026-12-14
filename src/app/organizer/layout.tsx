import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EventNav, type EventNavItem } from "@/app/organizer/_components/event-nav";
import { NoAccess } from "@/app/organizer/_components/no-access";
import { signOutAction } from "@/app/signin/actions";
import { TopNav } from "@/app/organizer/_components/top-nav";
import { getCurrentUser } from "@/lib/auth/current-user";
import { EVENT_CATEGORY_LABELS } from "@/lib/domain/event";
import { isOrgAdmin } from "@/lib/domain/org-admin";
import { managedOrgId, type CurrentUser } from "@/lib/domain/permissions";
import { ROLE_LABELS } from "@/lib/format/role-label";
import { getEventRepository, getShiftRepository } from "@/lib/repositories";
import { HOME_PATH } from "@/lib/routes";

// The sidebar and role come from the current user and the database, so never prerender.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Organizer · Event Shift Scheduler",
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

function roleLabel(user: CurrentUser | null, orgId: string | null): string {
  const role = user?.memberships.find((m) => m.orgId === orgId)?.role ?? user?.role;
  return role ? ROLE_LABELS[role] : "Signed out";
}

/** The ops console shell: dark header and event sidebar beside a dense working area. */
export default async function OrganizerLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  const orgId = managedOrgId(user);
  const events = orgId ? await sidebarEvents(orgId) : [];

  return (
    <div className="grid min-h-screen flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_1fr] bg-ops-bg font-sans text-sm text-ops-ink md:grid-cols-[240px_minmax(0,1fr)] md:grid-rows-[auto_1fr]">
      <header className="flex min-h-[52px] flex-wrap items-center gap-4 border-b border-side-line bg-side px-4 text-[#e6e9ec] md:col-span-2">
        <Link
          href={HOME_PATH}
          className="flex items-center gap-2 text-[15px] font-semibold text-[#e6e9ec] hover:text-white"
        >
          <span aria-hidden="true" className="size-2.5 rounded-xs bg-alarm" />
          Event Shift Scheduler
        </Link>
        <TopNav showMembers={orgId !== null && isOrgAdmin(user, orgId)} />
        <span className="ml-auto flex items-center gap-2 text-[13px] text-side-text">
          <span className="hidden sm:inline">{user?.name ?? "Not signed in"}</span>
          <span className="rounded bg-side-active px-[7px] py-0.5 text-[11px] font-semibold">
            {roleLabel(user, orgId)}
          </span>
          <Link
            href="/signin"
            className="text-side-text underline-offset-2 hover:text-white hover:underline"
          >
            Switch role
          </Link>
          {user && (
            <form action={signOutAction}>
              <button type="submit" className="text-side-text hover:text-white hover:underline">
                Sign out
              </button>
            </form>
          )}
        </span>
      </header>
      <aside className="border-side-line bg-side p-2 text-side-text md:border-r md:px-2.5 md:py-4">
        <h2 className="mx-2 mb-2 hidden text-xs font-semibold text-side-muted md:block">Events</h2>
        {orgId && <EventNav events={events} />}
      </aside>
      <main className="px-4 pt-5 pb-12 md:px-[max(16px,2.4vw)]">
        {orgId ? children : <NoAccess />}
      </main>
    </div>
  );
}
