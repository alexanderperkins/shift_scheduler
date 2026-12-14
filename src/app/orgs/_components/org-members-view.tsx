import { InviteForm } from "@/app/orgs/_components/invite-form";
import { MemberTable } from "@/app/orgs/_components/member-table";
import { banner, card, cardTitle } from "@/app/organizer/_components/styles";
import type { InviteRecord, OrgMember } from "@/lib/domain/org-admin";
import { ROLE_LABELS } from "@/lib/format/role-label";
import { formatShiftDay } from "@/lib/format/shift-time";
import type { OrgSummary } from "@/lib/repositories/org-repository";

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

/** The `?notice=` value when it is one the admin actions send, otherwise null, so nothing is reflected. */
export function knownNotice(value: unknown): string | null {
  return typeof value === "string" && value in NOTICES ? value : null;
}

const okBanner =
  "mb-3 rounded-md border border-ops-grn-ink bg-ops-grn px-2.5 py-2 text-[13px] text-ops-grn-ink";

/** Shown instead of member data to anyone who isn't an admin of the org. */
export function MembersNoAccess() {
  return (
    <div className={card}>
      <h2 className={cardTitle}>No access</h2>
      <p className="mt-2 mb-0 text-sm text-ops-muted">
        Only org admins can manage members and invite links for this organization.
      </p>
    </div>
  );
}

/** An org's invite links and members, in the organizer console's style. */
export function OrgMembersView({
  org,
  members,
  invites,
  currentUserId,
  notice,
}: {
  org: OrgSummary;
  members: readonly OrgMember[];
  invites: readonly InviteRecord[];
  currentUserId: string;
  notice: string | null;
}) {
  const shown = notice ? NOTICES[notice] : undefined;

  return (
    <div className="grid content-start gap-4">
      <h1 className="m-0 text-[clamp(24px,3vw,30px)] leading-tight font-semibold">
        Members · {org.name}
      </h1>
      {shown && (
        <p role="status" className={`m-0 ${shown.ok ? okBanner : banner}`}>
          {shown.text}
        </p>
      )}

      <section className={`${card} grid gap-3`} aria-labelledby="h-invite">
        <h2 id="h-invite" className={cardTitle}>
          Invite members
        </h2>
        <p className="m-0 text-[13px] text-ops-muted">
          Each link works once and expires after 7 days. Whoever opens it joins with the role you
          pick.
        </p>
        <InviteForm orgId={org.id} />
        {invites.length > 0 && (
          <div>
            <h3 className="m-0 mb-1.5 text-[13px] font-semibold">Open invites</h3>
            <ul className="m-0 grid list-none gap-1 p-0 text-[13px] text-ops-muted">
              {invites.map((invite) => (
                <li key={invite.id}>
                  {ROLE_LABELS[invite.role]} · Expires{" "}
                  {formatShiftDay(invite.expiresAt, { timeZone: "UTC", locale: "en-US" })}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section
        className="rounded-lg border border-ops-line bg-ops-card"
        aria-labelledby="h-members"
      >
        <h2 id="h-members" className={`${cardTitle} border-b border-ops-line px-4 py-3`}>
          Members ({members.length})
        </h2>
        <MemberTable orgId={org.id} members={members} currentUserId={currentUserId} />
      </section>
    </div>
  );
}
