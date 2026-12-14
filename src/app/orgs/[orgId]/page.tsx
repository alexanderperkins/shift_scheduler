import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { InviteForm } from "@/app/orgs/_components/invite-form";
import { MemberTable } from "@/app/orgs/_components/member-table";
import { OrgShell } from "@/app/orgs/_components/org-shell";
import { card, errorBanner, muted, okBanner, sectionHeading } from "@/app/orgs/_components/styles";
import { getCurrentUser } from "@/lib/auth/current-user";
import { ROLE_LABELS } from "@/lib/format/role-label";
import { formatShiftDay } from "@/lib/format/shift-time";
import { newInviteToken } from "@/lib/orgs/invite-token";
import { loadOrgAdmin } from "@/lib/orgs/org-service";
import { getOrgRepository } from "@/lib/repositories";
import { orgAdminPath } from "@/lib/routes";

// Read on every request so member changes show up immediately.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Members · Event Shift Scheduler",
};

/** Fixed text for each `?notice=` an admin action redirects with. Anything else shows nothing. */
const NOTICES: Readonly<Record<string, { ok: boolean; text: string }>> = {
  saved: { ok: true, text: "Saved." },
  "last-admin": {
    ok: false,
    text: "An organization needs at least one org admin. Make someone else an admin first. Nothing was changed.",
  },
  forbidden: { ok: false, text: "Only org admins can change members. Nothing was changed." },
  "not-found": { ok: false, text: "That person isn't a member of this organization." },
  invalid: { ok: false, text: "Choose a role. Nothing was changed." },
};

type OrgAdminPageProps = {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
};

export default async function OrgAdminPage({ params, searchParams }: OrgAdminPageProps) {
  const [{ orgId }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(orgAdminPath(orgId))}`);

  const view = await loadOrgAdmin(
    { user, orgs: getOrgRepository(), now: () => new Date(), newToken: newInviteToken },
    orgId,
  );
  if (view.status === "not-found") notFound();
  if (view.status === "forbidden") {
    return (
      <OrgShell user={user} title="No access">
        <p className={`${card} ${muted} px-6 py-6`}>
          Only org admins can manage members and invite links for this organization.
        </p>
      </OrgShell>
    );
  }

  const notice = typeof query.notice === "string" ? NOTICES[query.notice] : undefined;

  return (
    <OrgShell user={user} title={view.org.name}>
      {notice && (
        <p role="status" className={notice.ok ? okBanner : errorBanner}>
          {notice.text}
        </p>
      )}

      <section className={`${card} flex flex-col gap-4 px-6 py-5`} aria-labelledby="h-invite">
        <h2 id="h-invite" className={sectionHeading}>
          Invite members
        </h2>
        <p className={muted}>
          Each link works once and expires after 7 days. Whoever opens it joins with the role you
          pick.
        </p>
        <InviteForm orgId={view.org.id} />
        {view.invites.length > 0 && (
          <div>
            <h3 className="m-0 mb-2 text-[15px] font-semibold">Open invites</h3>
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-[#44443f]">
              {view.invites.map((invite) => (
                <li key={invite.id}>
                  {ROLE_LABELS[invite.role]} · Expires{" "}
                  {formatShiftDay(invite.expiresAt, { timeZone: "UTC", locale: "en-US" })}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className={`${card} overflow-hidden`} aria-labelledby="h-members">
        <h2 id="h-members" className={`${sectionHeading} border-b border-[#efefea] px-5 py-4`}>
          Members ({view.members.length})
        </h2>
        <MemberTable orgId={view.org.id} members={view.members} currentUserId={user.id} />
      </section>
    </OrgShell>
  );
}
