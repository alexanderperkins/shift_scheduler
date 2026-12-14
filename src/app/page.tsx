import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HomeView } from "@/app/_components/home-view";
import { SiteNav } from "@/app/_components/site-nav";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadHome } from "@/lib/home/home-service";
import { getEventRepository, getShiftRepository } from "@/lib/repositories";
import { HOME_PATH } from "@/lib/routes";

// Built from the current user and the database on every request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Home · Event Shift Scheduler",
};

/** Availability is stored by #13 (PR #29). Until it lands, it is unknown and no prompt is shown. */
async function noAvailabilityStoreYet(): Promise<boolean | null> {
  return null;
}

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(HOME_PATH)}`);

  const summary = await loadHome({
    user,
    events: getEventRepository(),
    shifts: getShiftRepository(),
    now: () => new Date(),
    hasAvailability: noAvailabilityStoreYet,
  });

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-[#f6f6f3] font-sans text-[#1a1a1a]">
      <SiteNav userName={user.name} managesAnyOrg={summary.managesAnyOrg} />
      <main className="mx-auto box-border w-full max-w-[1200px] px-6 pt-8 pb-14">
        <h1 className="m-0 mb-7 text-[30px] font-bold tracking-tight">Welcome back, {user.name}</h1>
        <HomeView summary={summary} />
      </main>
    </div>
  );
}
