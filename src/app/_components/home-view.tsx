import Link from "next/link";
import { LocalTime } from "@/app/organizer/_components/local-time";
import type {
  HomeOrg,
  HomeSummary,
  ManagedOrgSummary,
  UpcomingShift,
} from "@/lib/domain/home-summary";
import type { FormatOptions } from "@/lib/format/shift-time";
import { ROLE_LABELS } from "@/lib/format/role-label";
import {
  AVAILABILITY_PATH,
  CREATE_ORG_PATH,
  VOLUNTEER_SHIFTS_PATH,
  orgAdminPath,
  organizerEventPath,
} from "@/lib/routes";

type HomeViewProps = {
  summary: HomeSummary;
  /** Passed to LocalTime for server rendering and tests; the browser then shows its own zone. */
  formatOptions?: FormatOptions;
};

const card = "rounded-[14px] border border-[#e5e5e0] bg-white";
const sectionHeading = "m-0 text-[19px] font-semibold";
const secondaryButton =
  "inline-block rounded-lg border border-[#d4d4cd] bg-white px-4 py-2.5 text-sm font-semibold text-[#1a1a1a] hover:bg-[#f1f1ec]";
const primaryButton =
  "inline-block rounded-lg bg-[#0f766e] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#115e59]";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** One of the user's orgs. Organizers and admins also see its upcoming events and staffing alerts. */
function OrgCard({
  org,
  managed,
  formatOptions,
}: {
  org: HomeOrg;
  managed: ManagedOrgSummary | undefined;
  formatOptions?: FormatOptions;
}) {
  return (
    <article className={`${card} overflow-hidden`}>
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${managed ? "border-b border-[#efefea]" : ""}`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Link
            href={orgAdminPath(org.orgId)}
            className="text-[17px] font-semibold text-[#1a1a1a] hover:underline"
          >
            {org.name}
          </Link>
          <span className="rounded-full bg-[#e6f2f0] px-2 py-0.5 text-xs font-semibold text-[#0f5f58]">
            {ROLE_LABELS[org.role]}
          </span>
        </div>
        <Link href={orgAdminPath(org.orgId)} className={secondaryButton}>
          Open
        </Link>
      </div>
      {managed && <ManagedDetails org={managed} formatOptions={formatOptions} />}
    </article>
  );
}

function ManagedDetails({
  org,
  formatOptions,
}: {
  org: ManagedOrgSummary;
  formatOptions?: FormatOptions;
}) {
  return (
    <>
      {(org.understaffedCount > 0 || org.conflictCount > 0) && (
        <div className="flex flex-col gap-2.5 px-5 pt-4">
          {org.understaffedCount > 0 && (
            <p className="m-0 rounded-[10px] bg-[#fff4e0] px-3.5 py-3 text-sm font-semibold text-[#7a3a00]">
              {plural(org.understaffedCount, "shift", "shifts")} below minimum staffing
            </p>
          )}
          {org.conflictCount > 0 && (
            <p className="m-0 rounded-[10px] bg-[#fdecec] px-3.5 py-3 text-sm font-semibold text-[#8a1515]">
              {plural(org.conflictCount, "double-booking", "double-bookings")}
            </p>
          )}
        </div>
      )}

      {org.events.length === 0 ? (
        <p className="m-0 px-5 py-4 text-sm text-[#5f5f58]">No upcoming events.</p>
      ) : (
        <ul className="m-0 list-none px-5 pt-2 pb-2">
          {org.events.map((event) => (
            <li
              key={event.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#efefea] py-3.5 first:border-t-0"
            >
              <div className="min-w-0 flex-[1_1_220px]">
                <Link
                  href={organizerEventPath(event.id)}
                  className="text-[15px] font-semibold text-[#1a1a1a] hover:underline"
                >
                  {event.name}
                </Link>
                <p className="m-0 mt-0.5 text-[13px] text-[#5f5f58]">
                  Next shift{" "}
                  <LocalTime
                    start={event.nextStart}
                    end={event.nextStart}
                    show="day"
                    formatOptions={formatOptions}
                  />
                </p>
              </div>
              <p className="m-0 text-[13px] text-[#44443f]">
                {event.understaffedCount === 0 && event.conflictCount === 0
                  ? "All shifts staffed"
                  : [
                      event.understaffedCount > 0 && `${event.understaffedCount} understaffed`,
                      event.conflictCount > 0 &&
                        plural(event.conflictCount, "double-booking", "double-bookings"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ShiftRow({
  shift,
  formatOptions,
}: {
  shift: UpcomingShift;
  formatOptions?: FormatOptions;
}) {
  return (
    <li className="flex gap-3.5 border-t border-[#efefea] py-3.5 first:border-t-0">
      <div className="min-w-0 flex-1">
        <p className="m-0 text-[15px] font-semibold">{shift.eventName}</p>
        <p className="m-0 mt-0.5 text-[13px] text-[#44443f]">
          <LocalTime start={shift.start} end={shift.end} show="day" formatOptions={formatOptions} />
          {", "}
          <LocalTime
            start={shift.start}
            end={shift.end}
            show="time"
            formatOptions={formatOptions}
          />
        </p>
        {shift.address && <p className="m-0 mt-0.5 text-[13px] text-[#5f5f58]">{shift.address}</p>}
      </div>
    </li>
  );
}

/** The home page body: the user's orgs, then their upcoming shifts, or an empty state. */
export function HomeView({ summary, formatOptions }: HomeViewProps) {
  if (summary.isEmpty) {
    return (
      <section className={`${card} flex flex-col items-start gap-3 px-6 py-8`}>
        <h2 className={sectionHeading}>You aren&apos;t in any organization yet</h2>
        <p className="m-0 text-[15px] text-[#5f5f58]">
          Create one to start scheduling, or ask an organizer to invite you.
        </p>
        <Link href={CREATE_ORG_PATH} className={primaryButton}>
          Create organization
        </Link>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="orgs-heading" className="flex min-w-0 flex-col gap-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="orgs-heading" className={sectionHeading}>
            My organizations
          </h2>
          <Link href={CREATE_ORG_PATH} className="text-sm font-medium text-[#0f766e]">
            Create organization
          </Link>
        </div>
        {summary.orgs.map((org) => (
          <OrgCard
            key={org.orgId}
            org={org}
            managed={summary.managedOrgs?.find((m) => m.orgId === org.orgId)}
            formatOptions={formatOptions}
          />
        ))}
      </section>

      {summary.upcomingShifts && (
        <section aria-labelledby="shifts-heading" className="flex min-w-0 flex-col gap-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="shifts-heading" className={sectionHeading}>
              My upcoming shifts
            </h2>
            <Link href={VOLUNTEER_SHIFTS_PATH} className="text-sm font-medium text-[#0f766e]">
              See all
            </Link>
          </div>

          {summary.showAvailabilityPrompt && (
            <div className="flex flex-wrap items-center gap-3 rounded-[14px] bg-[#1a1a1a] px-[18px] py-4 text-white">
              <div className="flex-[1_1_200px]">
                <p className="m-0 text-[15px] font-semibold">Add your availability</p>
                <p className="m-0 mt-0.5 text-[13px] text-[#d4d4ce]">
                  Organizers use it to draft the schedule.
                </p>
              </div>
              <Link
                href={AVAILABILITY_PATH}
                className="rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#1a1a1a]"
              >
                Go to availability
              </Link>
            </div>
          )}

          <div className={`${card} px-[18px] py-1.5`}>
            {summary.upcomingShifts.length === 0 ? (
              <p className="m-0 py-3.5 text-sm text-[#5f5f58]">No upcoming shifts.</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {summary.upcomingShifts.map((shift) => (
                  <ShiftRow key={shift.shiftId} shift={shift} formatOptions={formatOptions} />
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
