import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/app/_components/back-link";
import { SiteNav } from "@/app/_components/site-nav";
import { knownNotice, OrgNoAccess, OrgPageView } from "@/app/orgs/_components/org-page-view";
import { getCurrentUser } from "@/lib/auth/current-user";
import { orgDeps } from "@/lib/orgs/org-deps";
import { loadOrgPage } from "@/lib/orgs/org-service";
import { getEventRepository, getShiftRepository } from "@/lib/repositories";
import { HOME_PATH, orgAdminPath } from "@/lib/routes";

// Read on every request so event and member changes show up immediately.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Organization · Event Shift Scheduler",
};

type OrgPageProps = {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
};

/** An org's page: any member sees its events and members; loadOrgPage decides what each role gets. */
export default async function OrgPage({ params, searchParams }: OrgPageProps) {
  const [{ orgId }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(orgAdminPath(orgId))}`);

  const page = await loadOrgPage(
    { ...orgDeps(user), events: getEventRepository(), shifts: getShiftRepository() },
    orgId,
  );
  if (page.status === "not-found") notFound();

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-[#f6f6f3] font-sans text-[#1a1a1a]">
      <SiteNav userName={user.name} />
      <main className="mx-auto box-border flex w-full max-w-[860px] flex-col gap-6 px-6 pt-8 pb-14">
        <BackLink href={HOME_PATH} label="Home" />
        {page.status === "ok" ? (
          <OrgPageView page={page} currentUserId={user.id} notice={knownNotice(query.notice)} />
        ) : (
          <OrgNoAccess />
        )}
      </main>
    </div>
  );
}
