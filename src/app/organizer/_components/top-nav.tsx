"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ORGANIZER_MEMBERS_PATH } from "@/lib/routes";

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

const MEMBERS_TAB: Tab = {
  href: ORGANIZER_MEMBERS_PATH,
  label: "Members",
  matches: (p) => p === ORGANIZER_MEMBERS_PATH,
};

/**
 * The header's section tabs. The current section gets the alarm underline. `showMembers` only hides
 * the tab: the Members page checks the org admin role on the server.
 */
export function TopNav({ showMembers = false }: { showMembers?: boolean }) {
  const pathname = usePathname();
  const tabs = showMembers ? [...TABS, MEMBERS_TAB] : TABS;
  return (
    <nav aria-label="Sections" className="flex gap-4">
      {tabs.map(({ href, label, matches }) => {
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
