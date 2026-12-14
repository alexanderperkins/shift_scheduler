import Link from "next/link";
import { InviteForm } from "@/app/orgs/_components/invite-form";
import { MemberTable } from "@/app/orgs/_components/member-table";
import {
  card,
  errorBanner,
  muted,
  okBanner,
  primaryButton,
  roleBadge,
  sectionTitle,
} from "@/app/orgs/_components/styles";
import { ROLE_LABELS } from "@/lib/format/role-label";
import { formatShiftDay } from "@/lib/format/shift-time";
import type { OrgPage } from "@/lib/orgs/org-service";
import { organizerDashboardPath, organizerEventPath } from "@/lib/routes";

/** Fixed text for each `?notice=` a member action redirects with. Anything else shows nothing. */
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

/** The `?notice=` value when it is one the member actions send, otherwise null, so nothing is reflected. */
export function knownNotice(value: unknown): string | null {
  return typeof value === "string" && value in NOTICES ? value : null;
}

/** Dates are fixed to UTC and en-US on the server, like the invite expiry. */
const DAY_FORMAT = { timeZone: "UTC", locale: "en-US" } as const;

/** Shown instead of any org data to someone who isn't a member. */
export function OrgNoAccess() {
  return (
    <div className={`${card} p-6`}>
      <p className={muted}>
        You aren&apos;t a member of this organization. Ask an org admin for an invite link.
      </p>
    </div>
  );
}

/**
 * An org's page for its members: its events and members. Organizers and admins can open the events
 * in the organizer console; only org admins see invites and member controls.
 */
export function OrgPageView({
  page,
  currentUserId,
  notice,
}: {
  page: Extract<OrgPage, { status: "ok" }>;
  currentUserId: string;
  notice: string | null;
}) {
  const shown = notice ? NOTICES[notice] : undefined;
  const { org, events, members, invites } = page;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="m-0 text-[30px] font-bold tracking-tight">{org.name}</h1>
          <span className={roleBadge}>{ROLE_LABELS[page.role]}</span>
        </div>
        {page.canManageEvents && (
          <Link href={organizerDashboardPath(org.id)} className={primaryButton}>
            Open dashboard
          </Link>
        )}
      </div>

      {shown && (
        <p role="status" className={shown.ok ? okBanner : errorBanner}>
          {shown.text}
        </p>
      )}

      <section className={card} aria-labelledby="h-events">
        <h2 id="h-events" className={`${sectionTitle} border-b border-[#e5e5e0] px-5 py-4`}>
          Events ({events.length})
        </h2>
        {events.length === 0 ? (
          <p className={`${muted} px-5 py-4`}>No events yet.</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {events.map((event) => (
              <li
                key={event.id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-[#e5e5e0] px-5 py-3 first:border-t-0"
              >
                {page.canManageEvents ? (
                  <Link
                    href={organizerEventPath(event.id)}
                    className="text-[15px] font-semibold text-[#0f766e]"
                  >
                    {event.name}
                  </Link>
                ) : (
                  <span className="text-[15px] font-semibold">{event.name}</span>
                )}
                <span className="text-sm text-[#5f5f58]">
                  {event.nextStart
                    ? `Next shift ${formatShiftDay(event.nextStart, DAY_FORMAT)} · ${event.upcomingShiftCount} upcoming`
                    : "No upcoming shifts"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {page.canManageMembers && (
        <section className={`${card} grid gap-3 p-5`} aria-labelledby="h-invite">
          <h2 id="h-invite" className={sectionTitle}>
            Invite members
          </h2>
          <p className={muted}>
            Each link works once and expires after 7 days. Whoever opens it joins with the role you
            pick.
          </p>
          <InviteForm orgId={org.id} />
          {invites.length > 0 && (
            <div>
              <h3 className="m-0 mb-1.5 text-sm font-semibold">Open invites</h3>
              <ul className="m-0 grid list-none gap-1 p-0 text-sm text-[#5f5f58]">
                {invites.map((invite) => (
                  <li key={invite.id}>
                    {ROLE_LABELS[invite.role]} · Expires{" "}
                    {formatShiftDay(invite.expiresAt, DAY_FORMAT)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section className={card} aria-labelledby="h-members">
        <h2 id="h-members" className={`${sectionTitle} border-b border-[#e5e5e0] px-5 py-4`}>
          Members ({members.length})
        </h2>
        <MemberTable
          orgId={org.id}
          members={members}
          currentUserId={currentUserId}
          editable={page.canManageMembers}
        />
      </section>
    </>
  );
}
