import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { LocalTime } from "@/app/organizer/_components/local-time";
import { VolunteersOnly } from "@/app/volunteer/_components/volunteers-only";
import { SignupControl } from "@/app/volunteer/shifts/signup-control";
import { getCurrentUser } from "@/lib/auth/current-user";
import { volunteerOrgIds } from "@/lib/domain/permissions";
import { getEventRepository, getShiftRepository } from "@/lib/repositories";
import { MY_SHIFTS_PATH } from "@/lib/routes";
import { volunteerShiftRows } from "@/lib/volunteer/volunteer-shift-rows";

// Read on every request so spots left and the user's own signups are current.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Volunteer shifts · Event Shift Scheduler",
};

const spots = (n: number) => (n === 1 ? "1 spot left" : `${n} spots left`);

export default async function VolunteerShiftsPage(): Promise<JSX.Element> {
  const user = await getCurrentUser();
  const orgIds = volunteerOrgIds(user);

  let body: JSX.Element;
  if (!user || orgIds.length === 0) {
    body = (
      <VolunteersOnly
        title="Only volunteers can sign up for shifts"
        message="Sign in with a volunteer account of an organization to see its shifts."
      />
    );
  } else {
    const events = (
      await Promise.all(orgIds.map((orgId) => getEventRepository().listByOrg(orgId)))
    ).flat();
    const shifts = (
      await Promise.all(events.map((event) => getShiftRepository().listByEvent(event.id)))
    ).flat();
    const rows = volunteerShiftRows(shifts, events, user.id, new Date().toISOString());

    body = (
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-200 dark:border-zinc-800">
          <tr>
            <th className="py-2 pr-4">Event</th>
            <th className="py-2 pr-4">Day</th>
            <th className="py-2 pr-4">Time</th>
            <th className="py-2 pr-4">Spots</th>
            <th className="py-2"></th>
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
                {row.mine && (
                  <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    Signed up
                  </span>
                )}
              </td>
              <td className="py-2 pr-4">
                <LocalTime start={row.start} end={row.end} show="day" />
              </td>
              <td className="py-2 pr-4">
                <LocalTime start={row.start} end={row.end} show="time" />
              </td>
              <td className="py-2 pr-4">{spots(row.spotsLeft)}</td>
              <td className="py-2">
                <SignupControl
                  shiftId={row.shiftId}
                  mine={row.mine}
                  full={row.spotsLeft === 0}
                  started={row.started}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10">
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <h1 className="text-2xl font-semibold">Volunteer shifts</h1>
        <Link href={MY_SHIFTS_PATH} className="text-sm font-medium text-teal-700 hover:underline">
          My shifts
        </Link>
      </div>
      {body}
    </main>
  );
}
