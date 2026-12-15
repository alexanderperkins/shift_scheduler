import type { Metadata } from "next";
import type { JSX } from "react";
import { ActionForm } from "@/app/_components/action-form";
import { LocalTime } from "@/app/organizer/_components/local-time";
import { checkInAction, checkOutAction } from "@/app/volunteer/actions";
import { SignupControl } from "@/app/volunteer/shifts/signup-control";
import { getCurrentUser } from "@/lib/auth/current-user";
import type { HoursStatus } from "@/lib/domain/hours-status";
import { volunteerOrgIds } from "@/lib/domain/permissions";
import { confirmedServiceMinutes } from "@/lib/domain/service-hours";
import {
  getAttendanceRepository,
  getEventRepository,
  getShiftRepository,
} from "@/lib/repositories";
import { HOURS_CSV_PATH } from "@/lib/routes";
import {
  myUpcomingShifts,
  volunteerShiftRows,
  type VolunteerShiftRow,
} from "@/lib/volunteer/volunteer-shift-rows";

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

const HOURS_BADGES: Readonly<Record<HoursStatus, { label: string; colors: string }>> = {
  confirmed: {
    label: "Confirmed",
    colors: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  },
  pending: {
    label: "Pending",
    colors: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  },
  "not-checked-in": {
    label: "Not checked in",
    colors: "bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300",
  },
};

function HoursBadge({ status }: { status: HoursStatus }) {
  const { label, colors } = HOURS_BADGES[status];
  return (
    <span data-hours={status} className={`rounded px-1.5 py-0.5 text-xs ${colors}`}>
      {label}
    </span>
  );
}

const addressText = (address: string | null) => address ?? "No address";

const attendanceButton =
  "rounded-md border border-zinc-300 px-3 py-1 text-sm font-medium hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900";

/** Check in or Check out for one of my shifts (issue #18). The server checks every rule again. */
function AttendanceControl({ row }: { row: VolunteerShiftRow }) {
  if (row.attendanceAction === "check-in") {
    return (
      <ActionForm
        action={checkInAction}
        hidden={{ shiftId: row.shiftId }}
        submitLabel="Check in"
        buttonClassName={attendanceButton}
      />
    );
  }
  if (row.attendanceAction === "check-out") {
    return (
      <ActionForm
        action={checkOutAction}
        hidden={{ shiftId: row.shiftId }}
        submitLabel="Check out"
        buttonClassName={attendanceButton}
      />
    );
  }
  return (
    <span className="text-xs text-zinc-500">
      {row.checkedIn ? "Checked out" : "Opens 15 min before start"}
    </span>
  );
}

/** Total confirmed hours and the CSV download of them. */
function HoursSummary({ minutes }: { minutes: number }) {
  const hours = Math.floor(minutes / 60);
  return (
    <p data-section="hours-summary" className="mb-8 text-sm text-zinc-600 dark:text-zinc-400">
      {`Confirmed service hours: ${hours} h ${minutes % 60} min · `}
      <a href={HOURS_CSV_PATH} download className="font-medium underline">
        Download CSV
      </a>
    </p>
  );
}

/** My upcoming shifts, at the top of the page. Read-only: Sign up / Withdraw stay in the table below. */
function MyShifts({ rows }: { rows: readonly VolunteerShiftRow[] }) {
  return (
    <section data-section="my-shifts" className="mb-10">
      <h2 className="mb-3 text-lg font-semibold">My shifts</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          You have no upcoming shifts. Sign up for one below.
        </p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 dark:border-zinc-800">
            <tr>
              <th className="py-2 pr-4">Event</th>
              <th className="py-2 pr-4">Day</th>
              <th className="py-2 pr-4">Time</th>
              <th className="py-2 pr-4">Address</th>
              <th className="py-2">Attendance</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.shiftId}
                data-my-shift-id={row.shiftId}
                className="border-b border-zinc-100 align-top dark:border-zinc-900"
              >
                <td className="py-2 pr-4">
                  {row.eventName}
                  {row.cancelled && <Badge tone="cancelled">Cancelled</Badge>}
                </td>
                <td className="py-2 pr-4">
                  <LocalTime start={row.start} end={row.end} show="day" />
                </td>
                <td className="py-2 pr-4">
                  <LocalTime start={row.start} end={row.end} show="time" />
                </td>
                <td className="py-2 pr-4">{addressText(row.address)}</td>
                <td className="py-2">{!row.cancelled && <AttendanceControl row={row} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/**
 * One table of shift rows. Upcoming rows get a spots column and the Sign up / Withdraw control; a cancelled
 * shift needs no action (cancelled shifts never block a signup). Ended rows are history only, with the
 * address and the volunteer's hours status.
 */
function ShiftTable({ rows, actions }: { rows: readonly VolunteerShiftRow[]; actions: boolean }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="border-b border-zinc-200 dark:border-zinc-800">
        <tr>
          <th className="py-2 pr-4">Event</th>
          <th className="py-2 pr-4">Day</th>
          <th className="py-2 pr-4">Time</th>
          {actions ? (
            <>
              <th className="py-2 pr-4">Spots</th>
              <th className="py-2"></th>
            </>
          ) : (
            <>
              <th className="py-2 pr-4">Address</th>
              <th className="py-2">Hours</th>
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
            {actions ? (
              <>
                <td className="py-2 pr-4">{row.cancelled ? "—" : spots(row.spotsLeft)}</td>
                <td className="py-2">
                  {!row.cancelled && (
                    <SignupControl
                      shiftId={row.shiftId}
                      mine={row.mine}
                      full={row.spotsLeft === 0}
                      started={row.started}
                      checkedIn={row.checkedIn}
                    />
                  )}
                </td>
              </>
            ) : (
              <>
                <td className="py-2 pr-4">{addressText(row.address)}</td>
                <td className="py-2">
                  {row.hours && <HoursBadge status={row.hours} />}
                  {row.attendanceAction === "check-out" && <AttendanceControl row={row} />}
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
    // Always the signed-in user's own records, never an id from the request.
    const attendance = await getAttendanceRepository().listByVolunteer(user.id);
    const rows = volunteerShiftRows(shifts, events, user.id, new Date().toISOString(), attendance);

    const upcoming = rows.filter((row) => !row.ended);
    const ended = rows.filter((row) => row.ended);

    body = (
      <>
        <MyShifts rows={myUpcomingShifts(rows)} />
        <HoursSummary minutes={confirmedServiceMinutes(user.id, attendance, shifts)} />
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
