import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/app/_components/action-form";
import { BackLink } from "@/app/_components/back-link";
import { SiteNav } from "@/app/_components/site-nav";
import { respondToInvitationAction } from "@/app/notifications/actions";
import { LocalTime } from "@/app/organizer/_components/local-time";
import { HOME_PATH, NOTIFICATIONS_PATH } from "@/lib/routes";
import { inboxDeps } from "@/lib/volunteer/inbox-deps";
import { loadInbox, markInboxRead } from "@/lib/volunteer/inbox-service";

// Read on every request: invitations and notices change outside this page.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Notifications · Event Shift Scheduler",
};

const cardClass = "rounded-[14px] border border-[#e5e5e0] bg-white p-5";
const acceptButton =
  "inline-flex min-h-9 items-center rounded-lg bg-[#0f766e] px-3 text-sm font-semibold text-white hover:bg-[#115e59] disabled:opacity-40";
const declineButton =
  "inline-flex min-h-9 items-center rounded-lg border border-[#e5e5e0] bg-white px-3 text-sm font-semibold text-[#44443f] hover:border-[#a3a39b] disabled:opacity-40";

function When({ start, end }: { start: string; end: string }) {
  return (
    <>
      <LocalTime start={start} end={end} show="day" /> ·{" "}
      <LocalTime start={start} end={end} show="time" />
    </>
  );
}

/**
 * The bell's page (issue #17): the signed-in user's open invitations, each with Accept and
 * Decline, and notices that an organizer removed them from a shift. Seeing the page marks the
 * notices read.
 */
export default async function NotificationsPage() {
  const deps = await inboxDeps();
  if (!deps.user) redirect(`/signin?callbackUrl=${encodeURIComponent(NOTIFICATIONS_PATH)}`);
  const inbox = await loadInbox(deps);
  if (inbox.status !== "ok") redirect("/signin");
  await markInboxRead(deps);

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-[#f6f6f3] font-sans text-[#1a1a1a]">
      <SiteNav userName={deps.user.name} />
      <main className="mx-auto box-border flex w-full max-w-[860px] flex-col gap-6 px-6 pt-8 pb-14">
        <div className="flex flex-col gap-3">
          <BackLink href={HOME_PATH} label="Home" />
          <h1 className="m-0 text-[30px] font-bold tracking-tight">Notifications</h1>
        </div>

        <section className={cardClass} aria-labelledby="h-invitations">
          <h2 id="h-invitations" className="m-0 mb-3 text-lg font-semibold">
            {`Invitations (${inbox.invitations.length})`}
          </h2>
          {inbox.invitations.length === 0 ? (
            <p className="m-0 text-sm text-[#5f5f58]">No open invitations.</p>
          ) : (
            <ul className="m-0 grid list-none gap-0 p-0">
              {inbox.invitations.map((i) => (
                <li
                  key={i.id}
                  className="grid gap-2 border-t border-[#e5e5e0] py-3 first:border-t-0"
                >
                  <p className="m-0 text-[15px] font-semibold">{i.eventName}</p>
                  <p className="m-0 text-sm text-[#5f5f58]">
                    <When start={i.start} end={i.end} />
                    {` · invited by ${i.invitedByName}`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <ActionForm
                      action={respondToInvitationAction}
                      hidden={{ id: i.id, answer: "accept" }}
                      submitLabel="Accept"
                      buttonClassName={acceptButton}
                    />
                    <ActionForm
                      action={respondToInvitationAction}
                      hidden={{ id: i.id, answer: "decline" }}
                      submitLabel="Decline"
                      buttonClassName={declineButton}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {inbox.answered.length > 0 && (
          <section className={cardClass} aria-labelledby="h-answered">
            <h2 id="h-answered" className="m-0 mb-3 text-lg font-semibold">
              Answered
            </h2>
            <ul className="m-0 grid list-none gap-0 p-0">
              {inbox.answered.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center gap-2 border-t border-[#e5e5e0] py-3 text-sm first:border-t-0"
                >
                  <span
                    className={`rounded px-1.5 text-[11px] font-bold ${
                      a.status === "accepted"
                        ? "bg-[#e6f2f0] text-[#0f766e]"
                        : "bg-[#f1f1ec] text-[#5f5f58]"
                    }`}
                  >
                    {a.status === "accepted" ? "Accepted" : "Declined"}
                  </span>
                  <span className="font-medium">{a.eventName}</span>
                  <span className="text-[#5f5f58]">
                    <When start={a.start} end={a.end} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {inbox.notices.length > 0 && (
          <section className={cardClass} aria-labelledby="h-notices">
            <h2 id="h-notices" className="m-0 mb-3 text-lg font-semibold">
              Updates
            </h2>
            <ul className="m-0 grid list-none gap-0 p-0">
              {inbox.notices.map((n) => (
                <li key={n.id} className="border-t border-[#e5e5e0] py-3 text-sm first:border-t-0">
                  {!n.read && (
                    <span className="mr-2 inline-block rounded bg-[#dc2626] px-1.5 text-[11px] font-bold text-white">
                      New
                    </span>
                  )}
                  {`You were removed from ${n.eventName}, `}
                  <When start={n.start} end={n.end} />.
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
