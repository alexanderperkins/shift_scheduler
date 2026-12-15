import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { BackLink } from "@/app/_components/back-link";
import { SiteNav } from "@/app/_components/site-nav";
import { LocalTime } from "@/app/organizer/_components/local-time";
import { getCurrentUser } from "@/lib/auth/current-user";
import { BROWSE_NAME_MAX_LENGTH, type BrowseFilters } from "@/lib/domain/browse-filters";
import type { BrowseEvent } from "@/lib/domain/browse-events";
import { EVENT_CATEGORIES, EVENT_CATEGORY_LABELS } from "@/lib/domain/event";
import { getEventRepository, getShiftRepository } from "@/lib/repositories";
import { BROWSE_EVENTS_PATH, HOME_PATH, VOLUNTEER_SHIFTS_PATH } from "@/lib/routes";
import { loadBrowseEvents } from "@/lib/volunteer/browse-service";

// Read on every request so open spots are current.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Browse events · Event Shift Scheduler",
};

type BrowseEventsPageProps = {
  searchParams: Promise<{ category?: string | string[]; q?: string | string[] }>;
};

const cardClass = "rounded-[14px] border border-[#e5e5e0] bg-white p-5";

const spots = (n: number) => (n === 0 ? "Full" : n === 1 ? "1 spot left" : `${n} spots left`);

function VolunteersOnly() {
  return (
    <section className={cardClass}>
      <h2 className="m-0 text-lg font-semibold">Only volunteers can browse events</h2>
      <p className="mt-2 mb-0 text-sm text-[#5f5f58]">
        Sign in with a volunteer account of an organization to see its published events.
      </p>
    </section>
  );
}

/** A plain GET form, so the filters live in the URL and work without JavaScript. */
function FilterForm({ filters }: { filters: BrowseFilters }) {
  return (
    <form action={BROWSE_EVENTS_PATH} method="get" className={`${cardClass} grid gap-4`}>
      <label className="grid gap-1 text-sm font-medium">
        Event name
        <input
          type="search"
          name="q"
          defaultValue={filters.name}
          maxLength={BROWSE_NAME_MAX_LENGTH}
          placeholder="e.g. Fair"
          className="rounded-lg border border-[#e5e5e0] px-3 py-2 font-normal"
        />
      </label>
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-sm font-medium">Categories</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {EVENT_CATEGORIES.map((category) => (
            <label key={category} className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                name="category"
                value={category}
                defaultChecked={filters.categories.includes(category)}
              />
              {EVENT_CATEGORY_LABELS[category]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="inline-flex min-h-9 items-center rounded-lg bg-[#0f766e] px-3 text-sm font-semibold text-white hover:bg-[#115e59]"
        >
          Apply filters
        </button>
        <Link href={BROWSE_EVENTS_PATH} className="text-sm font-medium text-[#0f766e]">
          Clear filters
        </Link>
      </div>
    </form>
  );
}

function EventCard({ event }: { event: BrowseEvent }) {
  return (
    <article data-event-id={event.eventId} className={`${cardClass} grid gap-3`}>
      <div className="grid gap-1">
        <h2 className="m-0 text-lg font-semibold">{event.name}</h2>
        <p className="m-0 text-sm text-[#5f5f58]">
          {EVENT_CATEGORY_LABELS[event.category]}
          {event.address ? ` · ${event.address}` : ""}
        </p>
        {event.description && <p className="m-0 text-sm">{event.description}</p>}
        {event.link && (
          <a
            href={event.link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-[#0f766e] hover:underline"
          >
            More information
          </a>
        )}
      </div>
      {event.shifts.length === 0 ? (
        <p className="m-0 text-sm text-[#5f5f58]">No upcoming shifts.</p>
      ) : (
        <ul className="m-0 grid list-none gap-0 p-0">
          {event.shifts.map((shift) => (
            <li
              key={shift.shiftId}
              data-shift-id={shift.shiftId}
              className="flex flex-wrap justify-between gap-2 border-t border-[#e5e5e0] py-2 text-sm"
            >
              <span>
                <LocalTime start={shift.start} end={shift.end} show="day" /> ·{" "}
                <LocalTime start={shift.start} end={shift.end} show="time" />
              </span>
              <span className={shift.spotsLeft === 0 ? "text-[#5f5f58]" : "font-medium"}>
                {spots(shift.spotsLeft)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/**
 * Browse events (#21): published events of the orgs where the user volunteers, filtered by
 * category and name from the URL. Read-only; signing up happens on the volunteer shifts page.
 */
export default async function BrowseEventsPage({
  searchParams,
}: BrowseEventsPageProps): Promise<JSX.Element> {
  const [query, user] = await Promise.all([searchParams, getCurrentUser()]);
  const result = await loadBrowseEvents(
    {
      user,
      events: getEventRepository(),
      shifts: getShiftRepository(),
      now: new Date().toISOString(),
    },
    query,
  );

  let body: JSX.Element;
  if (result.status === "volunteers-only") {
    body = <VolunteersOnly />;
  } else {
    const filtered = result.filters.categories.length > 0 || result.filters.name !== "";
    body = (
      <>
        <p className="m-0 text-sm text-[#5f5f58]">
          <Link href={VOLUNTEER_SHIFTS_PATH} className="font-medium text-[#0f766e] hover:underline">
            Sign up for shifts on the Volunteer shifts page →
          </Link>
        </p>
        <FilterForm filters={result.filters} />
        {result.events.length === 0 ? (
          <p className={`${cardClass} m-0 text-sm text-[#5f5f58]`}>
            {filtered ? "No events match your filters." : "No published events yet."}
          </p>
        ) : (
          result.events.map((event) => <EventCard key={event.eventId} event={event} />)
        )}
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-[#f6f6f3] font-sans text-[#1a1a1a]">
      {user && <SiteNav userName={user.name} />}
      <main className="mx-auto box-border flex w-full max-w-[860px] flex-col gap-6 px-6 pt-8 pb-14">
        <div className="flex flex-col gap-3">
          <BackLink href={HOME_PATH} label="Home" />
          <h1 className="m-0 text-[30px] font-bold tracking-tight">Browse events</h1>
        </div>
        {body}
      </main>
    </div>
  );
}
