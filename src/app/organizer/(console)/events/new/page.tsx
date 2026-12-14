import { EventForm } from "@/app/organizer/_components/event-form";
import { RulesCard } from "@/app/organizer/_components/rules-card";
import { card, cardTitle } from "@/app/organizer/_components/styles";

export default async function NewEventPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <p className="m-0 -mb-2 text-xs text-ops-muted lg:col-span-2">Events / New event</p>
      <h1 className="m-0 text-[clamp(24px,3vw,30px)] leading-tight font-semibold lg:col-span-2">
        New event
      </h1>
      <div className="grid content-start gap-4">
        <EventForm />
        <RulesCard />
      </div>
      <section className={card} aria-labelledby="h-shifts">
        <h2 id="h-shifts" className={`${cardTitle} mb-3`}>
          Shifts
        </h2>
        <p className="rounded-md border border-dashed border-ops-line p-6 text-center text-ops-muted">
          Save the event first, then add its shifts.
        </p>
      </section>
    </div>
  );
}
