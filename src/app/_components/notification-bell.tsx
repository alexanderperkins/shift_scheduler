"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ACTION_SUCCEEDED_EVENT } from "@/app/_components/action-form";
import { NOTIFICATIONS_COUNT_PATH, NOTIFICATIONS_PATH } from "@/lib/routes";

/**
 * The bell in the site nav (issue #17): links to the inbox and shows how many invitations and
 * notices are waiting. The count is fetched after load (and on every navigation), so pages don't
 * each have to load it.
 */
export function NotificationBell() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  const [version, setVersion] = useState(0);

  // An accepted, declined or removed invitation changes the count without a navigation.
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(ACTION_SUCCEEDED_EVENT, bump);
    return () => window.removeEventListener(ACTION_SUCCEEDED_EVENT, bump);
  }, []);

  useEffect(() => {
    let live = true;
    fetch(NOTIFICATIONS_COUNT_PATH, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: unknown) => {
        const value =
          typeof body === "object" && body !== null ? (body as { count?: unknown }).count : null;
        if (live && typeof value === "number") setCount(value);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [pathname, version]);

  return (
    <Link
      href={NOTIFICATIONS_PATH}
      aria-label="Notifications"
      title={count > 0 ? `${count} waiting` : "Notifications"}
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#44443f] hover:bg-[#f1f1ec] hover:text-[#1a1a1a]"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {count > 0 && (
        <span className="absolute top-1 right-1 min-w-4 rounded-full bg-[#dc2626] px-1 text-center text-[10px] leading-4 font-bold text-white">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}
