import { DashboardView } from "@/app/organizer/_components/dashboard-view";
import { NoAccess } from "@/app/organizer/_components/no-access";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadDashboard } from "@/lib/organizer/dashboard-service";
import { getEventRepository, getShiftRepository } from "@/lib/repositories";

// Read on every request so staffing changes and the clock are always current.
export const dynamic = "force-dynamic";

type DashboardPageProps = {
  searchParams: Promise<{ show?: string | string[] }>;
};

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const [query, user] = await Promise.all([searchParams, getCurrentUser()]);
  const includePast = query.show === "all";
  const result = await loadDashboard(
    { user, events: getEventRepository(), shifts: getShiftRepository(), now: () => new Date() },
    { includePast },
  );
  // The role is checked in loadDashboard on the server, not by hiding links.
  if (result.status !== "ok") return <NoAccess />;

  return (
    <div className="grid content-start gap-4">
      <h1 className="m-0 text-[clamp(24px,3vw,30px)] leading-tight font-semibold">Dashboard</h1>
      <DashboardView dashboard={result.dashboard} includePast={includePast} />
    </div>
  );
}
