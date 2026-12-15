import { ConsoleFrame, loadConsoleEvents } from "@/app/organizer/_components/console-frame";
import { EventForm } from "@/app/organizer/_components/event-form";
import { NoAccess } from "@/app/organizer/_components/no-access";
import { card, cardTitle } from "@/app/organizer/_components/styles";
import { getCurrentUser } from "@/lib/auth/current-user";
import { pickManagedOrgId } from "@/lib/domain/permissions";

export const dynamic = "force-dynamic";

type NewEventPageProps = {
  /** `?org=<id>`: the org the event is created in. Without it, the user's first managed org. */
  searchParams: Promise<{ org?: string | string[] }>;
};

export default async function NewEventPage({ searchParams }: NewEventPageProps) {
  const [query, user] = await Promise.all([searchParams, getCurrentUser()]);
  // Checked on the server; createEvent checks the role again when the form is saved.
  const orgId = pickManagedOrgId(user, query.org);
  if (!orgId) return <NoAccess />;
  const events = await loadConsoleEvents(orgId);
  return (
    <ConsoleFrame orgId={orgId} events={events}>
      <div className="grid content-start gap-4">
        <p className="m-0 -mb-2 text-xs text-ops-muted">Events / New event</p>
        <h1 className="m-0 text-[30px] leading-tight font-bold tracking-tight">New event</h1>
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 md:grid-cols-2">
          <EventForm orgId={orgId} />
          <section className={`${card} self-start`} aria-labelledby="h-shifts">
            <h2 id="h-shifts" className={`${cardTitle} mb-3`}>
              Shifts
            </h2>
            <p className="rounded-lg border border-dashed border-ops-line p-6 text-center text-ops-muted">
              Save the event first, then add its shifts.
            </p>
          </section>
        </div>
      </div>
    </ConsoleFrame>
  );
}
