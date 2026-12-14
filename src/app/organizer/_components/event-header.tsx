"use client";

import { useState } from "react";
import { EventForm } from "@/app/organizer/_components/event-form";
import { button } from "@/app/organizer/_components/styles";
import type { OrgEvent } from "@/lib/domain/event";

/** The link's host, shown as its text ("example.org"), or the link itself if it can't be parsed. */
function linkLabel(link: string): string {
  try {
    return new URL(link).host;
  } catch {
    return link;
  }
}

/**
 * The event's name with an "Edit details" button beside it, and its description and link below.
 * The event details form stays hidden until the button opens it.
 */
export function EventHeader({ event }: { event: OrgEvent }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 text-[30px] leading-tight font-bold tracking-tight">{event.name}</h1>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="event-details"
          className={button}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "Close" : "Edit details"}
        </button>
      </div>
      {event.description && (
        <p className="m-0 max-w-3xl text-[15px] whitespace-pre-line text-ops-muted">
          {event.description}
        </p>
      )}
      {event.link && (
        <a
          href={event.link}
          target="_blank"
          rel="noopener noreferrer"
          className="w-fit text-sm font-medium text-ops-blue hover:underline"
        >
          {linkLabel(event.link)} ↗
        </a>
      )}
      {open && (
        <div id="event-details" className="mt-2 max-w-2xl">
          <EventForm key={event.id} event={event} onSaved={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
