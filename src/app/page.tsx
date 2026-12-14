import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HomeView } from "@/app/_components/home-view";
import { SiteNav } from "@/app/_components/site-nav";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadHome } from "@/lib/home/home-service";
import { hasUpcomingAvailability } from "@/lib/domain/availability";
import {
  getAvailabilityRepository,
  getOrgRepository,
  getEventRepository,
  getShiftRepository,
} from "@/lib/repositories";
import { HOME_PATH } from "@/lib/routes";

// Built from the current user and the database on every request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Home · Event Shift Scheduler",
};

/** Whether the user has a saved availability window (#13) that hasn't ended yet. */
async function hasAvailability(userId: string): Promise<boolean> {
  const windows = await getAvailabilityRepository().listByVolunteer(userId);
  return hasUpcomingAvailability(windows, userId, new Date().toISOString());
}

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(HOME_PATH)}`);

  const summary = await loadHome({
    user,
    events: getEventRepository(),
    shifts: getShiftRepository(),
    now: () => new Date(),
    hasAvailability,
    orgName: async (orgId) => (await getOrgRepository().get(orgId))?.name ?? null,
  });

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-[#f6f6f3] font-sans text-[#1a1a1a]">
      <SiteNav userName={user.name} />
      <main className="mx-auto box-border w-full max-w-[1200px] px-6 pt-8 pb-14">
        <h1 className="m-0 mb-7 text-[30px] font-bold tracking-tight">Welcome back, {user.name}</h1>
        <HomeView summary={summary} />
      </main>
    </div>
  );
}
