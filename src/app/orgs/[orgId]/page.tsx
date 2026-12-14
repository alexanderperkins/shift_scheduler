import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import {
  knownNotice,
  MembersNoAccess,
  OrgMembersView,
} from "@/app/orgs/_components/org-members-view";
import { SiteNav } from "@/app/_components/site-nav";
import { getCurrentUser } from "@/lib/auth/current-user";
import { managedOrgId } from "@/lib/domain/permissions";
import { orgDeps } from "@/lib/orgs/org-deps";
import { loadOrgAdmin } from "@/lib/orgs/org-service";
import { ORGANIZER_MEMBERS_PATH, orgAdminPath } from "@/lib/routes";

// Read on every request so member changes show up immediately.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Members · Event Shift Scheduler",
};

type OrgAdminPageProps = {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
};

/**
 * An org's members. For the org the organizer console shows, this forwards to the console's Members
 * tab so admins manage events and members in one place; any other org the user administers is
 * shown here.
 */
export default async function OrgAdminPage({ params, searchParams }: OrgAdminPageProps) {
  const [{ orgId }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(orgAdminPath(orgId))}`);

  const view = await loadOrgAdmin(orgDeps(user), orgId);
  if (view.status === "not-found") notFound();
  const notice = knownNotice(query.notice);
  if (view.status === "ok" && view.org.id === managedOrgId(user)) {
    redirect(notice ? `${ORGANIZER_MEMBERS_PATH}?notice=${notice}` : ORGANIZER_MEMBERS_PATH);
  }

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-ops-bg font-sans text-sm text-ops-ink">
      <SiteNav userName={user.name} managesAnyOrg={managedOrgId(user) !== null} />
      <main className="mx-auto box-border w-full max-w-[860px] px-4 pt-5 pb-12">
        {view.status === "ok" ? (
          <OrgMembersView
            org={view.org}
            members={view.members}
            invites={view.invites}
            currentUserId={user.id}
            notice={notice}
          />
        ) : (
          <MembersNoAccess />
        )}
      </main>
    </div>
  );
}
