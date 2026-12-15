import Link from "next/link";
import { notFound } from "next/navigation";
import { ConsoleFrame, loadConsoleEvents } from "@/app/organizer/_components/console-frame";
import { AttendancePanel } from "@/app/organizer/_components/attendance-panel";
import { DraftPanel } from "@/app/organizer/_components/draft-panel";
import { VolunteersPanel } from "@/app/organizer/_components/volunteers-panel";
import { EventHeader } from "@/app/organizer/_components/event-header";
import { NoAccess } from "@/app/organizer/_components/no-access";
import { OpsShiftTable } from "@/app/organizer/_components/ops-shift-table";
import { ShiftForm } from "@/app/organizer/_components/shift-form";
import { StaffingStats } from "@/app/organizer/_components/staffing-stats";
import { card, cardTitle, primaryButton } from "@/app/organizer/_components/styles";
import { getCurrentUser } from "@/lib/auth/current-user";
import { staffingAfterDraft } from "@/lib/domain/invitation";
import { canManageEvents } from "@/lib/domain/permissions";
import { summarizeStaffing } from "@/lib/domain/staffing-summary";
import { loadLatestDraft } from "@/lib/organizer/draft-service";
import { listEventAttendance } from "@/lib/organizer/attendance-service";
import {
  getAttendanceRepository,
  getDraftRunRepository,
  getEventRepository,
  getInvitationRepository,
  getOrgRepository,
  getShiftRepository,
} from "@/lib/repositories";
import { organizerEventPath } from "@/lib/routes";

// Read on every request so saved changes show up immediately.
export const dynamic = "force-dynamic";

type EventPageProps = {
  params: Promise<{ eventId: string }>;
  /** `?shift=<id>` opens the edit form for that shift; `?add=1` opens the add form. */
  searchParams: Promise<{ shift?: string | string[]; add?: string | string[] }>;
};

export default async function EventPage({ params, searchParams }: EventPageProps) {
  const [{ eventId }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const event = await getEventRepository().get(eventId);
  if (!event) notFound();
  // Checked on the server against the org stored on the event, not anything the browser sent.
  if (!canManageEvents(user, event.orgId)) return <NoAccess />;

  const [shifts, draft, members, navEvents, pending, attendance] = await Promise.all([
    getShiftRepository().listByEvent(event.id),
    loadLatestDraft(
      { user, events: getEventRepository(), drafts: getDraftRunRepository() },
      event.id,
    ),
    getOrgRepository().listMembers(event.orgId),
    loadConsoleEvents(event.orgId),
    getInvitationRepository().listPending(),
    listEventAttendance(
      {
        user,
        events: getEventRepository(),
        shifts: getShiftRepository(),
        attendance: getAttendanceRepository(),
        now: () => new Date(),
      },
      event.id,
    ),
  ]);
  const run = draft.status === "ok" ? draft.run : null;
  const names = new Map(members.map((m) => [m.userId, m.name]));
  const volunteers = members
    .filter((m) => m.role === "VOLUNTEER")
    .map((m) => ({ id: m.userId, name: m.name }));
  const shiftIds = new Set(shifts.map((s) => s.id));
  const invitations = pending.filter((i) => shiftIds.has(i.shiftId));
  const editingId = typeof query.shift === "string" ? query.shift : undefined;
  const editing = shifts.find((s) => s.id === editingId && !s.cancelled);
  const latestEnd = shifts
    .filter((s) => !s.cancelled)
    .reduce<string | undefined>(
      (max, s) => (!max || Date.parse(s.end) > Date.parse(max) ? s.end : max),
      undefined,
    );
  const activeCount = shifts.filter((s) => !s.cancelled).length;
  // The shift form stays hidden until Add shift or a row's Edit opens it, and shows below the table.
  const formOpen = Boolean(editing) || query.add === "1";

  return (
    <ConsoleFrame orgId={event.orgId} events={navEvents}>
      <div className="grid content-start gap-4">
        <p className="m-0 -mb-2 text-xs text-ops-muted">Events / {event.name}</p>
        <EventHeader event={event} />
        <section className={card} aria-labelledby="h-shifts">
          <div className="mb-3 flex flex-wrap items-center gap-2.5">
            <h2 id="h-shifts" className={cardTitle}>
              Shifts
            </h2>
            <p className="m-0 flex-1 text-xs text-ops-muted">
              {`${activeCount} active · ${shifts.length - activeCount} cancelled`}
            </p>
            {!formOpen && (
              <Link
                href={`${organizerEventPath(event.id)}?add=1`}
                scroll={false}
                className={primaryButton}
              >
                + Add shift
              </Link>
            )}
          </div>
          <StaffingStats summary={summarizeStaffing(shifts)} />
          <OpsShiftTable eventId={event.id} shifts={shifts} editingShiftId={editing?.id} />
        </section>
        <DraftPanel
          eventId={event.id}
          run={run}
          shifts={shifts}
          names={names}
          volunteers={volunteers}
          staffing={staffingAfterDraft(shifts, invitations, run?.accepted ?? [])}
        />
        <VolunteersPanel
          shifts={shifts}
          invitations={invitations}
          names={names}
          volunteers={volunteers}
        />
        <AttendancePanel
          shifts={shifts}
          records={attendance.status === "ok" ? attendance.records : []}
          names={names}
        />
        {formOpen && (
          <div className="max-w-xl">
            <ShiftForm
              key={editing?.id ?? "new"}
              eventId={event.id}
              shift={editing}
              suggestedStart={latestEnd}
            />
          </div>
        )}
      </div>
    </ConsoleFrame>
  );
}
