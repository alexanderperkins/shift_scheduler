import { EventForm } from "@/app/organizer/_components/event-form";
import { RulesCard } from "@/app/organizer/_components/rules-card";
import { card, cardTitle } from "@/app/organizer/_components/styles";

export default async function NewEventPage() {
  return (
    <div className="grid content-start gap-4">
      <p className="m-0 -mb-2 text-xs text-ops-muted">Events / New event</p>
      <h1 className="m-0 text-[30px] leading-tight font-bold tracking-tight">New event</h1>
      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 md:grid-cols-2">
        <EventForm />
        <section className={`${card} self-start`} aria-labelledby="h-shifts">
          <h2 id="h-shifts" className={`${cardTitle} mb-3`}>
            Shifts
          </h2>
          <p className="rounded-lg border border-dashed border-ops-line p-6 text-center text-ops-muted">
            Save the event first, then add its shifts.
          </p>
        </section>
      </div>
      <RulesCard />
    </div>
  );
}
