import type { Metadata } from "next";
import type { JSX } from "react";
import { LocalTime } from "@/app/organizer/_components/local-time";
import { SignupControl } from "@/app/volunteer/shifts/signup-control";
import { getCurrentUser } from "@/lib/auth/current-user";
import { volunteerOrgIds } from "@/lib/domain/permissions";
import { getEventRepository, getShiftRepository } from "@/lib/repositories";
import { volunteerShiftRows, type VolunteerShiftRow } from "@/lib/volunteer/volunteer-shift-rows";

// Read on every request so spots left and the user's own signups are current.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Volunteer shifts · Event Shift Scheduler",
};

function VolunteersOnly() {
  return (
    <div className="rounded-lg border border-zinc-200 p-6 dark:border-zinc-800">
      <h2 className="text-lg font-semibold">Only volunteers can sign up for shifts</h2>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        Sign in with a volunteer account of an organization to see its shifts.
      </p>
    </div>
  );
}

const spots = (n: number) => (n === 1 ? "1 spot left" : `${n} spots left`);

function Badge({ tone, children }: { tone: "mine" | "cancelled"; children: string }) {
  const colors =
    tone === "mine"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
      : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300";
  return <span className={`ml-2 rounded px-1.5 py-0.5 text-xs ${colors}`}>{children}</span>;
}

/**
 * One table of shift rows. Upcoming rows get a spots column and the Sign up / Withdraw control; a cancelled
 * shift needs no action (cancelled shifts never block a signup), and ended rows are history only.
 */
function ShiftTable({ rows, actions }: { rows: readonly VolunteerShiftRow[]; actions: boolean }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="border-b border-zinc-200 dark:border-zinc-800">
        <tr>
          <th className="py-2 pr-4">Event</th>
          <th className="py-2 pr-4">Day</th>
          <th className="py-2 pr-4">Time</th>
          {actions && (
            <>
              <th className="py-2 pr-4">Spots</th>
              <th className="py-2"></th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.shiftId}
            data-shift-id={row.shiftId}
            className="border-b border-zinc-100 align-top dark:border-zinc-900"
          >
            <td className="py-2 pr-4">
              {row.eventName}
              {row.cancelled ? (
                <Badge tone="cancelled">Cancelled</Badge>
              ) : (
                row.mine && !row.ended && <Badge tone="mine">Signed up</Badge>
              )}
            </td>
            <td className="py-2 pr-4">
              <LocalTime start={row.start} end={row.end} show="day" />
            </td>
            <td className="py-2 pr-4">
              <LocalTime start={row.start} end={row.end} show="time" />
            </td>
            {actions && (
              <>
                <td className="py-2 pr-4">{row.cancelled ? "—" : spots(row.spotsLeft)}</td>
                <td className="py-2">
                  {!row.cancelled && (
                    <SignupControl
                      shiftId={row.shiftId}
                      mine={row.mine}
                      full={row.spotsLeft === 0}
                      started={row.started}
                    />
                  )}
                </td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function VolunteerShiftsPage(): Promise<JSX.Element> {
  const user = await getCurrentUser();
  const orgIds = volunteerOrgIds(user);

  let body: JSX.Element;
  if (!user || orgIds.length === 0) {
    body = <VolunteersOnly />;
  } else {
    const events = (
      await Promise.all(orgIds.map((orgId) => getEventRepository().listByOrg(orgId)))
    ).flat();
    const shifts = (
      await Promise.all(events.map((event) => getShiftRepository().listByEvent(event.id)))
    ).flat();
    const rows = volunteerShiftRows(shifts, events, user.id, new Date().toISOString());

    const upcoming = rows.filter((row) => !row.ended);
    const ended = rows.filter((row) => row.ended);

    body = (
      <>
        <ShiftTable rows={upcoming} actions />
        {ended.length > 0 && (
          <details className="mt-8">
            <summary className="cursor-pointer text-sm font-medium text-zinc-600 dark:text-zinc-400">
              Ended shifts ({ended.length})
            </summary>
            <div className="mt-2">
              <ShiftTable rows={ended} actions={false} />
            </div>
          </details>
        )}
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-semibold">Volunteer shifts</h1>
      {body}
    </main>
  );
}
