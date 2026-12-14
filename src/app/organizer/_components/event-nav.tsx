"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type EventNavItem = {
  id: string;
  name: string;
  categoryLabel: string;
  activeShiftCount: number;
};

/** The events card's list, in the home page's light style. Highlights the event in the current URL. */
export function EventNav({
  events,
  newEventHref,
}: {
  events: readonly EventNavItem[];
  /** The new event form for the same org. */
  newEventHref: string;
}) {
  const pathname = usePathname();
  const linkBase =
    "flex min-h-11 shrink-0 flex-col justify-center rounded-lg px-2.5 py-2 text-left text-[#1a1a1a] hover:bg-[#f1f1ec] md:w-full";
  return (
    <nav aria-label="Events" className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
      {events.map((event) => {
        const href = `/organizer/events/${event.id}`;
        const active = pathname === href;
        return (
          <Link
            key={event.id}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`${linkBase} ${active ? "bg-[#e6f2f0] text-[#0f766e] hover:bg-[#e6f2f0]" : ""}`}
          >
            <strong className="font-medium">{event.name}</strong>
            <span className="text-xs text-[#5f5f58]">
              {`${event.categoryLabel} · ${event.activeShiftCount} shift${event.activeShiftCount === 1 ? "" : "s"}`}
            </span>
          </Link>
        );
      })}
      <Link
        href={newEventHref}
        aria-current={pathname === "/organizer/events/new" ? "page" : undefined}
        className="flex min-h-9 shrink-0 items-center rounded-lg border border-[#d4d4cd] px-2.5 font-semibold text-[#0f766e] hover:bg-[#f1f1ec] md:mt-2 aria-[current=page]:bg-[#e6f2f0]"
      >
        + New event
      </Link>
    </nav>
  );
}
