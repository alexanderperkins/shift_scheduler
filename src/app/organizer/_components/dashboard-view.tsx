import Link from "next/link";
import { LocalTime } from "@/app/organizer/_components/local-time";
import { STATUS_PILL, card, cardTitle, pill, smallButton } from "@/app/organizer/_components/styles";
import type { Dashboard, DashboardConflict, DashboardRow } from "@/lib/domain/dashboard";
import type { FormatOptions } from "@/lib/format/shift-time";

type DashboardViewProps = {
  dashboard: Dashboard;
  includePast?: boolean;
  formatOptions?: FormatOptions;
};

function Stats({ dashboard }: { dashboard: Dashboard }) {
  const stats = [
    { key: "understaffed", label: "Understaffed", value: dashboard.counts.understaffed, alarm: true },
    { key: "openSpots", label: "Open spots", value: dashboard.openSpots, alarm: true },
    { key: "conflicts", label: "Double-bookings", value: dashboard.conflictCount, alarm: true },
    { key: "covered", label: "Covered", value: dashboard.counts.covered, alarm: false },
    { key: "overstaffed", label: "Overstaffed", value: dashboard.counts.overstaffed, alarm: false },
  ];
  return (
    <dl className="mb-3.5 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-ops-line bg-ops-line sm:grid-cols-5">
      {stats.map(({ key, label, value, alarm }) => (
        <div key={key} data-stat={key} className="flex flex-col-reverse bg-ops-card px-3 py-2.5">
          <dt className="text-xs text-ops-muted">{label}</dt>
          <dd className={`m-0 text-2xl leading-tight font-semibold ${alarm && value > 0 ? "text-alarm" : ""}`}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ConflictNote({
  shiftId,
  conflict,
  formatOptions,
}: {
  shiftId: string;
  conflict: DashboardConflict;
  formatOptions?: FormatOptions;
}) {
  const { volunteerId, otherShiftId, otherShift } = conflict;
  return (
    <li
      data-conflict-shift={shiftId}
      data-volunteer={volunteerId}
      data-other-shift={otherShiftId ?? undefined}
      className="text-xs text-ops-err"
    >
      <span className="font-mono">{volunteerId}</span>
      {" is double-booked with "}
      {otherShift ? (
        <>
          {otherShift.eventName}{" "}
          <LocalTime start={otherShift.start} end={otherShift.end} show="day" formatOptions={formatOptions} />
          {", "}
          <LocalTime start={otherShift.start} end={otherShift.end} show="time" formatOptions={formatOptions} />
        </>
      ) : (
        "a shift in another organization"
      )}
    </li>
  );
}

function Row({ row, formatOptions }: { row: DashboardRow; formatOptions?: FormatOptions }) {
  const { shift, status, conflicts } = row;
  const badge = STATUS_PILL[status];
  const flagged = status === "understaffed" || conflicts.length > 0;
  return (
    <tr
      data-shift-id={shift.id}
      data-status={status}
      className={`border-b border-ops-line align-top ${flagged ? "shadow-[inset_3px_0_0_var(--color-alarm)]" : ""}`}
    >
      <td className="py-2 pr-2.5 pl-2.5 whitespace-nowrap">
        <LocalTime start={shift.start} end={shift.end} show="day" formatOptions={formatOptions} />
      </td>
      <td className="py-2 pr-2.5 font-mono text-xs whitespace-nowrap">
        <LocalTime start={shift.start} end={shift.end} show="time" formatOptions={formatOptions} />
      </td>
      <td className="py-2 pr-2.5">{row.eventName}</td>
      <td className="py-2 pr-2.5 font-mono text-xs whitespace-nowrap">
        {`${shift.assignedVolunteerIds.length}/${shift.minStaff}–${shift.maxStaff}`}
      </td>
      <td className="py-2 pr-2.5">
        <span className={`${pill} ${badge.className}`}>{badge.label}</span>
        {conflicts.length > 0 && (
          <ul className="mt-1.5 mb-0 grid list-none gap-0.5 p-0">
            {conflicts.map((c, i) => (
              <ConflictNote key={i} shiftId={shift.id} conflict={c} formatOptions={formatOptions} />
            ))}
          </ul>
        )}
      </td>
      <td className="py-2 pr-2.5 text-right whitespace-nowrap">
        <Link href={`/organizer/events/${shift.eventId}?shift=${shift.id}`} className={smallButton}>
          Open
        </Link>
      </td>
    </tr>
  );
}

/** The organizer dashboard: stats, then every listed shift with its status and any double-bookings. */
export function DashboardView({ dashboard, includePast = false, formatOptions }: DashboardViewProps) {
  return (
    <section className={card} aria-labelledby="h-dashboard-shifts">
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <h2 id="h-dashboard-shifts" className={cardTitle}>
          {includePast ? "All shifts" : "Upcoming shifts"}
        </h2>
        <p className="m-0 flex-1 text-xs text-ops-muted">Cancelled shifts are not shown.</p>
        <Link href={includePast ? "/organizer/dashboard" : "/organizer/dashboard?show=all"} className={smallButton}>
          {includePast ? "Upcoming only" : "Include past shifts"}
        </Link>
      </div>
      <Stats dashboard={dashboard} />
      {dashboard.rows.length === 0 ? (
        <p className="rounded-md border border-dashed border-ops-line p-6 text-center text-ops-muted">
          {includePast ? "No shifts yet." : "No upcoming shifts."}
        </p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-ops-line text-[11px] text-ops-muted">
                <th scope="col" className="py-1.5 pr-2.5 pl-2.5 font-semibold">Date</th>
                <th scope="col" className="py-1.5 pr-2.5 font-semibold">Time</th>
                <th scope="col" className="py-1.5 pr-2.5 font-semibold">Event</th>
                <th scope="col" className="py-1.5 pr-2.5 font-semibold">Staffing</th>
                <th scope="col" className="py-1.5 pr-2.5 font-semibold">Status</th>
                <th scope="col" className="py-1.5 font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {dashboard.rows.map((row) => (
                <Row key={row.shift.id} row={row} formatOptions={formatOptions} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
