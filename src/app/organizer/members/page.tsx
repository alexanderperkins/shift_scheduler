import {
  knownNotice,
  MembersNoAccess,
  OrgMembersView,
} from "@/app/orgs/_components/org-members-view";
import { getCurrentUser } from "@/lib/auth/current-user";
import { managedOrgId } from "@/lib/domain/permissions";
import { orgDeps } from "@/lib/orgs/org-deps";
import { loadOrgAdmin } from "@/lib/orgs/org-service";

// Read on every request so member changes show up immediately.
export const dynamic = "force-dynamic";

type MembersPageProps = { searchParams: Promise<{ notice?: string | string[] }> };

/** The console org's members and invite links. The admin role is checked in loadOrgAdmin, on the server. */
export default async function MembersPage({ searchParams }: MembersPageProps) {
  const [query, user] = await Promise.all([searchParams, getCurrentUser()]);
  const view = await loadOrgAdmin(orgDeps(user), managedOrgId(user));
  if (view.status !== "ok" || !user) return <MembersNoAccess />;

  return (
    <OrgMembersView
      org={view.org}
      members={view.members}
      invites={view.invites}
      currentUserId={user.id}
      notice={knownNotice(query.notice)}
    />
  );
}
