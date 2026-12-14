import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteNav } from "@/app/_components/site-nav";
import { DashboardView } from "@/app/organizer/_components/dashboard-view";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadDashboard } from "@/lib/organizer/dashboard-service";
import { getEventRepository, getOrgRepository, getShiftRepository } from "@/lib/repositories";
import {
  ORGANIZER_DASHBOARD_PATH,
  organizerDashboardPath,
  organizerEventsPath,
} from "@/lib/routes";

// Read on every request so staffing changes and the clock are always current.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard · Event Shift Scheduler",
};

type DashboardPageProps = {
  /** `?org=<id>` picks one of the user's managed orgs; `?show=all` includes past shifts. */
  searchParams: Promise<{ show?: string | string[]; org?: string | string[] }>;
};

/**
 * The organizer dashboard, in the home page's light style (outside the organizer console's layout).
 * The role is checked in loadDashboard on the server, not by hiding links.
 */
export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const [query, user] = await Promise.all([searchParams, getCurrentUser()]);
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(ORGANIZER_DASHBOARD_PATH)}`);
  const includePast = query.show === "all";
  const result = await loadDashboard(
    { user, events: getEventRepository(), shifts: getShiftRepository(), now: () => new Date() },
    { includePast, orgId: query.org },
  );
  const orgs =
    result.status === "ok"
      ? await Promise.all(
          result.managedOrgIds.map(async (id) => ({
            id,
            name: (await getOrgRepository().get(id))?.name ?? id,
          })),
        )
      : [];
  const current = result.status === "ok" ? orgs.find((o) => o.id === result.orgId) : undefined;
  const others = orgs.filter((o) => o.id !== current?.id);

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-[#f6f6f3] font-sans text-[#1a1a1a]">
      <SiteNav userName={user.name} />
      <main className="mx-auto box-border flex w-full max-w-[1200px] flex-col gap-6 px-6 pt-8 pb-14">
        {result.status === "ok" ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="m-0 text-[30px] font-bold tracking-tight">Dashboard</h1>
                {current && <p className="m-0 mt-1 text-[15px] text-[#5f5f58]">{current.name}</p>}
                {others.length > 0 && (
                  <nav aria-label="Other organizations" className="mt-1 text-sm text-[#5f5f58]">
                    {"Switch to "}
                    {others.map((org, i) => (
                      <span key={org.id}>
                        {i > 0 && " · "}
                        <Link
                          href={organizerDashboardPath(org.id)}
                          className="font-medium text-[#0f766e] hover:underline"
                        >
                          {org.name}
                        </Link>
                      </span>
                    ))}
                  </nav>
                )}
              </div>
              <Link
                href={organizerEventsPath(result.orgId)}
                className="inline-block rounded-lg bg-[#0f766e] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#115e59]"
              >
                Manage events
              </Link>
            </div>
            <DashboardView
              dashboard={result.dashboard}
              includePast={includePast}
              orgId={result.orgId}
            />
          </>
        ) : (
          <div className="rounded-[14px] border border-[#e5e5e0] bg-white p-6">
            <h1 className="m-0 text-xl font-bold">You don&apos;t have access to this page</h1>
            <p className="m-0 mt-2 text-[15px] text-[#5f5f58]">
              Only organizers and org admins can see the dashboard.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
