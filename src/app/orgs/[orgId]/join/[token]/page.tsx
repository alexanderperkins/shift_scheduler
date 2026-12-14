import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { joinOrgAction } from "@/app/orgs/actions";
import { OrgShell } from "@/app/orgs/_components/org-shell";
import { card, muted, primaryButton } from "@/app/orgs/_components/styles";
import { getCurrentUser } from "@/lib/auth/current-user";
import type { InviteCheck } from "@/lib/domain/org-admin";
import { ROLE_LABELS } from "@/lib/format/role-label";
import { newInviteToken } from "@/lib/orgs/invite-token";
import { previewInvite } from "@/lib/orgs/org-service";
import { getOrgRepository } from "@/lib/repositories";
import { HOME_PATH, orgJoinPath } from "@/lib/routes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Join an organization · Event Shift Scheduler",
};

/** Why a link can't be used. Expired and used links say so; others don't reveal whether the invite exists. */
const PROBLEMS: Readonly<Record<Exclude<InviteCheck, "ok" | "already-member">, string>> = {
  expired: "This invite link has expired. Ask an org admin for a new one.",
  used: "This invite link has already been used. Each link works once: ask an org admin for a new one.",
  "not-found": "This invite link isn't valid. Check that you copied all of it.",
  "wrong-org": "This invite link isn't valid. Check that you copied all of it.",
};

type JoinPageProps = { params: Promise<{ orgId: string; token: string }> };

export default async function JoinPage({ params }: JoinPageProps) {
  const [{ orgId, token }, user] = await Promise.all([params, getCurrentUser()]);
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(orgJoinPath(orgId, token))}`);

  const preview = await previewInvite(
    { user, orgs: getOrgRepository(), now: () => new Date(), newToken: newInviteToken },
    orgId,
    token,
  );

  if (preview.check === "ok" && preview.role) {
    return (
      <OrgShell user={user} title={`Join ${preview.orgName ?? "this organization"}`}>
        <form
          action={joinOrgAction}
          className={`${card} flex flex-col items-start gap-4 px-6 py-6`}
        >
          <p className={muted}>You&apos;ve been invited to join as {ROLE_LABELS[preview.role]}.</p>
          <input type="hidden" name="orgId" value={orgId} />
          <input type="hidden" name="token" value={token} />
          <button type="submit" className={primaryButton}>
            Join organization
          </button>
        </form>
      </OrgShell>
    );
  }

  const text =
    preview.check === "already-member"
      ? `You're already a member of ${preview.orgName ?? "this organization"}.`
      : PROBLEMS[preview.check === "ok" ? "not-found" : preview.check];

  return (
    <OrgShell user={user} title="Invite link">
      <div className={`${card} flex flex-col items-start gap-4 px-6 py-6`}>
        <p className={muted}>{text}</p>
        <Link href={HOME_PATH} className={primaryButton}>
          Go to home
        </Link>
      </div>
    </OrgShell>
  );
}
