"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type EventNavItem = {
  id: string;
  name: string;
  categoryLabel: string;
  activeShiftCount: number;
};

/** The dark sidebar's event list. Highlights the event in the current URL. */
export function EventNav({ events }: { events: readonly EventNavItem[] }) {
  const pathname = usePathname();
  const linkBase =
    "flex min-h-11 shrink-0 flex-col justify-center rounded-md px-2.5 py-2 text-left text-side-text hover:bg-side-hover md:w-full";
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
            className={`${linkBase} ${active ? "bg-side-active text-white shadow-[inset_2px_0_0_var(--color-alarm)]" : ""}`}
          >
            <strong className="font-medium">{event.name}</strong>
            <span className="text-xs text-side-muted">
              {`${event.categoryLabel} · ${event.activeShiftCount} shift${event.activeShiftCount === 1 ? "" : "s"}`}
            </span>
          </Link>
        );
      })}
      <Link
        href="/organizer/events/new"
        aria-current={pathname === "/organizer/events/new" ? "page" : undefined}
        className="flex min-h-9 shrink-0 items-center rounded-md border border-[#2f363e] px-2.5 text-side-text hover:bg-side-hover md:mx-2 md:mt-2.5 aria-[current=page]:bg-side-active"
      >
        + New event
      </Link>
    </nav>
  );
}
