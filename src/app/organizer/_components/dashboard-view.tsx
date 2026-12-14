import Link from "next/link";
import { LocalTime } from "@/app/organizer/_components/local-time";
import type { Dashboard, DashboardConflict, DashboardRow } from "@/lib/domain/dashboard";
import type { ShiftDisplayStatus } from "@/lib/domain/staffing-status";
import type { FormatOptions } from "@/lib/format/shift-time";
import { ORGANIZER_DASHBOARD_PATH, organizerDashboardPath, organizerEventPath } from "@/lib/routes";

// The home page's light theme (see src/app/_components/home-view.tsx).
const card = "rounded-[14px] border border-[#e5e5e0] bg-white";
const secondaryButton =
  "inline-block whitespace-nowrap rounded-lg border border-[#d4d4cd] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#1a1a1a] hover:bg-[#f1f1ec]";
const pill = "inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold";
const STATUS_PILL: Record<ShiftDisplayStatus, { label: string; className: string }> = {
  understaffed: { label: "Understaffed", className: "bg-[#fff4e0] text-[#7a3a00]" },
  covered: { label: "Covered", className: "bg-[#e6f2f0] text-[#0f5f58]" },
  overstaffed: { label: "Overstaffed", className: "bg-[#eef0fb] text-[#33408a]" },
  cancelled: { label: "Cancelled", className: "bg-[#f1f1ec] text-[#5f5f58]" },
};

/** The stats row: gaps (understaffed, open spots, double-bookings) turn red when non-zero. */
function Stats({ dashboard }: { dashboard: Dashboard }) {
  const stats = [
    {
      key: "understaffed",
      label: "Understaffed",
      alarm: true,
      value: dashboard.counts.understaffed,
    },
    { key: "openSpots", label: "Open spots", alarm: true, value: dashboard.openSpots },
    { key: "conflicts", label: "Double-bookings", alarm: true, value: dashboard.conflictCount },
    { key: "covered", label: "Covered", alarm: false, value: dashboard.counts.covered },
    { key: "overstaffed", label: "Overstaffed", alarm: false, value: dashboard.counts.overstaffed },
  ];
  return (
    <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-5">
      {stats.map(({ key, label, alarm, value }) => (
        <div key={key} data-stat={key} className={`${card} flex flex-col-reverse px-5 py-4`}>
          <dt className="text-[13px] text-[#5f5f58]">{label}</dt>
          <dd
            className={`m-0 text-[28px] leading-tight font-bold ${alarm && value > 0 ? "text-[#b42318]" : ""}`}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type DashboardViewProps = {
  dashboard: Dashboard;
  includePast?: boolean;
  /** The org shown, so the "past shifts" toggle stays on it. */
  orgId?: string;
  formatOptions?: FormatOptions;
};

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
      className="text-[13px] text-[#8a1515]"
    >
      <span className="font-mono">{volunteerId}</span>
      {" is double-booked with "}
      {otherShift ? (
        <>
          {otherShift.eventName}{" "}
          <LocalTime
            start={otherShift.start}
            end={otherShift.end}
            show="day"
            formatOptions={formatOptions}
          />
          {", "}
          <LocalTime
            start={otherShift.start}
            end={otherShift.end}
            show="time"
            formatOptions={formatOptions}
          />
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
      className={`border-t border-[#efefea] align-top ${flagged ? "shadow-[inset_3px_0_0_#b42318]" : ""}`}
    >
      <td className="py-3.5 pr-3 pl-5 whitespace-nowrap">
        <LocalTime start={shift.start} end={shift.end} show="day" formatOptions={formatOptions} />
      </td>
      <td className="py-3.5 pr-3 whitespace-nowrap text-[#44443f]">
        <LocalTime start={shift.start} end={shift.end} show="time" formatOptions={formatOptions} />
      </td>
      <td className="py-3.5 pr-3 font-semibold">{row.eventName}</td>
      <td className="py-3.5 pr-3 whitespace-nowrap text-[#44443f]">
        {`${shift.assignedVolunteerIds.length}/${shift.minStaff}–${shift.maxStaff}`}
      </td>
      <td className="py-3.5 pr-3">
        <span className={`${pill} ${badge.className}`}>{badge.label}</span>
        {conflicts.length > 0 && (
          <ul className="mt-1.5 mb-0 grid list-none gap-0.5 p-0">
            {conflicts.map((c, i) => (
              <ConflictNote key={i} shiftId={shift.id} conflict={c} formatOptions={formatOptions} />
            ))}
          </ul>
        )}
      </td>
      <td className="py-3.5 pr-5 text-right whitespace-nowrap">
        <Link
          href={`${organizerEventPath(shift.eventId)}?shift=${shift.id}`}
          className={secondaryButton}
        >
          Open
        </Link>
      </td>
    </tr>
  );
}

/** The organizer dashboard: stats, then every listed shift with its status and any double-bookings. */
export function DashboardView({
  dashboard,
  includePast = false,
  orgId,
  formatOptions,
}: DashboardViewProps) {
  const toggleHref = orgId
    ? organizerDashboardPath(orgId, { showAll: !includePast })
    : includePast
      ? ORGANIZER_DASHBOARD_PATH
      : `${ORGANIZER_DASHBOARD_PATH}?show=all`;
  return (
    <div className="flex flex-col gap-6">
      <Stats dashboard={dashboard} />
      <section className={`${card} overflow-hidden`} aria-labelledby="h-dashboard-shifts">
        <div className="flex flex-wrap items-center gap-3 border-b border-[#efefea] px-5 py-4">
          <h2 id="h-dashboard-shifts" className="m-0 text-[19px] font-semibold">
            {includePast ? "All shifts" : "Upcoming shifts"}
          </h2>
          <p className="m-0 flex-1 text-[13px] text-[#5f5f58]">Cancelled shifts are not shown.</p>
          <Link href={toggleHref} className={secondaryButton}>
            {includePast ? "Upcoming only" : "Include past shifts"}
          </Link>
        </div>
        {dashboard.rows.length === 0 ? (
          <p className="m-0 px-5 py-8 text-center text-[15px] text-[#5f5f58]">
            {includePast ? "No shifts yet." : "No upcoming shifts."}
          </p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="text-xs text-[#5f5f58]">
                  <th scope="col" className="py-2.5 pr-3 pl-5 font-semibold">
                    Date
                  </th>
                  <th scope="col" className="py-2.5 pr-3 font-semibold">
                    Time
                  </th>
                  <th scope="col" className="py-2.5 pr-3 font-semibold">
                    Event
                  </th>
                  <th scope="col" className="py-2.5 pr-3 font-semibold">
                    Staffing
                  </th>
                  <th scope="col" className="py-2.5 pr-3 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="py-2.5 pr-5 font-semibold">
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
    </div>
  );
}
