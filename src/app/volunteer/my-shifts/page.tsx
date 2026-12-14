import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { JSX } from "react";
import { LocalTime } from "@/app/organizer/_components/local-time";
import { VolunteersOnly } from "@/app/volunteer/_components/volunteers-only";
import { getCurrentUser } from "@/lib/auth/current-user";
import type { MyShiftRow } from "@/lib/domain/my-shifts";
import {
  getAttendanceRepository,
  getEventRepository,
  getShiftRepository,
} from "@/lib/repositories";
import { MY_SHIFTS_PATH, VOLUNTEER_SHIFTS_PATH } from "@/lib/routes";
import { loadMyShifts } from "@/lib/volunteer/my-shifts-service";

// Read on every request so signups, withdrawals and confirmed hours show at once.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My shifts · Event Shift Scheduler",
};

const badge = "ml-2 rounded px-1.5 py-0.5 text-xs font-medium";
const cancelledBadge = `${badge} bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300`;
const confirmedBadge = `${badge} bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300`;
const pendingBadge = `${badge} bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300`;

function ShiftTable({ rows, showHours }: { rows: readonly MyShiftRow[]; showHours: boolean }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="border-b border-zinc-200 dark:border-zinc-800">
        <tr>
          <th className="py-2 pr-4">Event</th>
          <th className="py-2 pr-4">Day</th>
          <th className="py-2 pr-4">Time</th>
          <th className="py-2 pr-4">Address</th>
          {showHours && <th className="py-2">Hours</th>}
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
              {row.cancelled && <span className={cancelledBadge}>Cancelled</span>}
            </td>
            <td className="py-2 pr-4">
              <LocalTime start={row.start} end={row.end} show="day" />
            </td>
            <td className="py-2 pr-4">
              <LocalTime start={row.start} end={row.end} show="time" />
            </td>
            <td className="py-2 pr-4">{row.address ?? "No address"}</td>
            {showHours && (
              <td className="py-2">
                {row.hoursStatus === "confirmed" && (
                  <span className={confirmedBadge}>Confirmed</span>
                )}
                {row.hoursStatus === "pending" && <span className={pendingBadge}>Pending</span>}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Section({ title, children }: { title: string; children: JSX.Element }) {
  return (
    <section className="mb-10">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const emptyText = "text-sm text-zinc-600 dark:text-zinc-400";

export default async function MyShiftsPage(): Promise<JSX.Element> {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(MY_SHIFTS_PATH)}`);

  const result = await loadMyShifts({
    user,
    events: getEventRepository(),
    shifts: getShiftRepository(),
    attendance: getAttendanceRepository(),
    now: () => new Date(),
  });

  let body: JSX.Element;
  if (result.status === "forbidden") {
    body = (
      <VolunteersOnly
        title="Only volunteers have shifts"
        message="Join an organization as a volunteer to sign up for shifts and see them here."
      />
    );
  } else {
    const upcoming = result.rows.filter((row) => row.timing === "upcoming");
    const past = result.rows.filter((row) => row.timing === "past");
    body = (
      <>
        <Section title="Upcoming">
          {upcoming.length > 0 ? (
            <ShiftTable rows={upcoming} showHours={false} />
          ) : (
            <p className={emptyText}>
              You have no upcoming shifts.{" "}
              <Link
                href={VOLUNTEER_SHIFTS_PATH}
                className="font-medium text-teal-700 hover:underline"
              >
                Find a shift to sign up for
              </Link>
            </p>
          )}
        </Section>
        <Section title="Past">
          {past.length > 0 ? (
            <ShiftTable rows={past} showHours />
          ) : (
            <p className={emptyText}>No past shifts yet.</p>
          )}
        </Section>
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10">
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <h1 className="text-2xl font-semibold">My shifts</h1>
        <Link
          href={VOLUNTEER_SHIFTS_PATH}
          className="text-sm font-medium text-teal-700 hover:underline"
        >
          Find shifts
        </Link>
      </div>
      {body}
    </main>
  );
}
