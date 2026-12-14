import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { removeAvailabilityAction } from "@/app/availability/actions";
import { AvailabilityCalendar } from "@/app/availability/_components/availability-calendar";
import { AvailabilityForm } from "@/app/availability/_components/availability-form";
import { LocalRange } from "@/app/availability/_components/local-range";
import { card, cardTitle, smallDangerButton } from "@/app/organizer/_components/styles";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  getAvailabilityRepository,
  getEventRepository,
  getShiftRepository,
} from "@/lib/repositories";
import { AVAILABILITY_PATH } from "@/lib/routes";
import { listMyAvailability, type MyWindow } from "@/lib/volunteer/availability-service";
import { listMyOccupiedShifts } from "@/lib/volunteer/occupied-service";

// The windows come from the current user and the database, so never prerender.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My availability · Event Shift Scheduler",
};

function WindowList({ windows }: { windows: readonly MyWindow[] }) {
  if (windows.length === 0) {
    return (
      <p className="text-sm text-ops-muted">
        You haven&apos;t added any availability yet. Organizers can only schedule you inside these
        windows.
      </p>
    );
  }
  return (
    <ul className="m-0 list-none divide-y divide-ops-line p-0">
      {windows.map((window) => (
        <li
          key={window.id}
          data-window-id={window.id}
          className="flex flex-wrap items-center gap-3 py-2.5"
        >
          <span className="flex-1 font-medium tabular-nums">
            <LocalRange start={window.start} end={window.end} />
          </span>
          <form action={removeAvailabilityAction}>
            <input type="hidden" name="id" value={window.id} />
            <button type="submit" className={smallDangerButton}>
              Remove
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}

/** The signed-in user's own availability windows, with or without an org: list, remove, and add (overlapping windows are merged). */
export default async function AvailabilityPage() {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(AVAILABILITY_PATH)}`);

  const result = await listMyAvailability({ user, availability: getAvailabilityRepository() });
  // Only a signed-out visitor is refused, and they were sent to sign-in above.
  if (result.status !== "ok")
    redirect(`/signin?callbackUrl=${encodeURIComponent(AVAILABILITY_PATH)}`);

  const occupied = await listMyOccupiedShifts({
    user,
    events: getEventRepository(),
    shifts: getShiftRepository(),
  });

  return (
    <div className="min-h-screen flex-1 bg-ops-bg px-4 pt-6 pb-12 font-sans text-sm text-ops-ink">
      <main className="mx-auto grid max-w-5xl gap-4">
        <div>
          <Link href="/" className="text-xs text-ops-muted hover:underline">
            ← Home
          </Link>
          <h1 className="mt-1 text-xl font-semibold">My availability</h1>
        </div>
        <AvailabilityCalendar windows={result.windows} occupied={occupied} />
        <section className={card} aria-labelledby="h-windows">
          <h2 id="h-windows" className={`${cardTitle} mb-2`}>
            All my windows
          </h2>
          <WindowList windows={result.windows} />
        </section>
        <AvailabilityForm />
      </main>
    </div>
  );
}
