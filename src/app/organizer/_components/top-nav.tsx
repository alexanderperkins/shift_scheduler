"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Tab = { href: string; label: string; matches: (pathname: string) => boolean };

const TABS: readonly Tab[] = [
  {
    href: "/organizer/dashboard",
    label: "Dashboard",
    matches: (p: string) => p === "/organizer/dashboard",
  },
  {
    href: "/organizer/events",
    label: "Events",
    matches: (p: string) => p.startsWith("/organizer/events"),
  },
];

/** The header's section tabs. The current section gets the alarm underline. */
export function TopNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections" className="flex gap-4">
      {TABS.map(({ href, label, matches }) => {
        const active = matches(pathname);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`border-b-2 py-[15px] font-medium ${active ? "border-alarm text-white" : "border-transparent text-side-text hover:text-white"}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
