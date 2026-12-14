import Link from "next/link";
import { signOutAction } from "@/app/signin/actions";
import {
  AVAILABILITY_PATH,
  HOME_PATH,
  MY_SHIFTS_PATH,
  ORGANIZER_DASHBOARD_PATH,
  VOLUNTEER_SHIFTS_PATH,
} from "@/lib/routes";

type SiteNavProps = {
  userName: string;
  /** Shows the Organizer link. This only hides a link: the organizer pages check the role on the server. */
  managesAnyOrg: boolean;
};

const linkClass =
  "rounded-lg px-3 py-2.5 text-sm font-medium text-[#44443f] hover:bg-[#f1f1ec] hover:text-[#1a1a1a]";

/** The signed-in app's top bar. */
export function SiteNav({ userName, managesAnyOrg }: SiteNavProps) {
  return (
    <header className="border-b border-[#e5e5e0] bg-white">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3"
      >
        <Link
          href={HOME_PATH}
          className="flex items-center gap-2.5 text-[17px] font-bold text-[#1a1a1a]"
        >
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#0f766e"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="17" rx="2" />
            <path d="M3 9h18M8 2v4M16 2v4M8 14l2.5 2.5L16 12" />
          </svg>
          Shift Scheduler
        </Link>
        <div className="flex flex-auto flex-wrap gap-1">
          <Link
            href={HOME_PATH}
            aria-current="page"
            className="rounded-lg bg-[#e6f2f0] px-3 py-2.5 text-sm font-semibold text-[#0f766e]"
          >
            Home
          </Link>
          <Link href={MY_SHIFTS_PATH} className={linkClass}>
            My shifts
          </Link>
          <Link href={VOLUNTEER_SHIFTS_PATH} className={linkClass}>
            Volunteer shifts
          </Link>
          <Link href={AVAILABILITY_PATH} className={linkClass}>
            My availability
          </Link>
          {managesAnyOrg && (
            <Link href={ORGANIZER_DASHBOARD_PATH} className={linkClass}>
              Organizer
            </Link>
          )}
        </div>
        <span className="flex items-center gap-3 text-sm text-[#44443f]">
          <span className="hidden sm:inline">{userName}</span>
          <form action={signOutAction}>
            <button type="submit" className={linkClass}>
              Sign out
            </button>
          </form>
        </span>
      </nav>
    </header>
  );
}
