import type { Availability } from "@/lib/domain/availability";
import type { OrgEvent } from "@/lib/domain/event";
import type { Membership } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";

/**
 * A second demo org for trying the AI schedule draft (#16). The demo organizer, admin and Ana are
 * members too, so one-click demo sign-in reaches it (home page → My organizations → Draft Test Club).
 *
 * - Winter Market (2027-01-16): some volunteers already on, every shift still short. setup/stalls/
 *   music overlap each other; teardown starts when stalls ends (back-to-back, no conflict).
 * - Park Cleanup (2027-01-23): nobody signed up yet. north and south are at the same time; lunch
 *   overlaps both and sorting.
 * - Availability differs per volunteer: full day, partial (doesn't cover a whole shift), two touching
 *   windows, only one of the two days, or none at all (Lee).
 *
 * Times are UTC (14:00Z is 9 AM in Boston). Ids are fixed so re-seeding updates the same rows. Use
 * draftDemoAt(now), not the raw lists, to load the data: it moves the dates forward once they pass.
 */
export const DRAFT_DEMO_ORG = {
  id: "org-draft-test",
  name: "Draft Test Club",
  slug: "draft-test-club",
};

/** New volunteers who only belong to Draft Test Club. */
export const draftDemoUsers: readonly { id: string; name: string; email: string }[] = [
  { id: "vol-fay", name: "Fay", email: "fay@example.com" },
  { id: "vol-gus", name: "Gus", email: "gus@example.com" },
  { id: "vol-hana", name: "Hana", email: "hana@example.com" },
  { id: "vol-ivan", name: "Ivan", email: "ivan@example.com" },
  { id: "vol-jo", name: "Jo", email: "jo@example.com" },
  { id: "vol-kim", name: "Kim", email: "kim@example.com" },
  { id: "vol-lee", name: "Lee", email: "lee@example.com" },
];

/** Every Draft Test Club membership, by user id. */
export const draftDemoMemberships: readonly { userId: string; role: Membership["role"] }[] = [
  { userId: "user-admin", role: "ORG_ADMIN" },
  { userId: "user-organizer", role: "ORGANIZER" },
  { userId: "vol-ana", role: "VOLUNTEER" },
  ...draftDemoUsers.map((u) => ({ userId: u.id, role: "VOLUNTEER" as const })),
];

export const draftDemoEvents: readonly OrgEvent[] = [
  {
    id: "winter-market",
    orgId: DRAFT_DEMO_ORG.id,
    name: "Winter Market",
    category: "FUNDRAISING",
    address: "Copley Square, Boston, MA",
    description:
      "Test data for the AI draft: some volunteers are already on, every shift is still short.",
    status: "PUBLISHED",
  },
  {
    id: "park-cleanup",
    orgId: DRAFT_DEMO_ORG.id,
    name: "Park Cleanup",
    category: "ENVIRONMENT",
    address: "Back Bay Fens, Boston, MA",
    description: "Test data for the AI draft: no one has signed up yet.",
    // The one demo draft: hidden from Browse events (#21) until its schedule is published.
    status: "DRAFT",
  },
];

const jan16 = (hhmm: string) => `2027-01-16T${hhmm}:00.000Z`;
const jan23 = (hhmm: string) => `2027-01-23T${hhmm}:00.000Z`;

function shift(
  id: string,
  eventId: string,
  start: string,
  end: string,
  minStaff: number,
  maxStaff: number,
  assignedVolunteerIds: readonly string[] = [],
): Shift {
  return { id, eventId, start, end, minStaff, maxStaff, cancelled: false, assignedVolunteerIds };
}

export const draftDemoShifts: readonly Shift[] = [
  // Winter Market: 2 of 4 shifts overlap the next one; all are below minStaff.
  shift("wm-setup", "winter-market", jan16("14:00"), jan16("16:00"), 2, 3, ["vol-fay"]),
  shift("wm-stalls", "winter-market", jan16("15:00"), jan16("18:00"), 3, 4, [
    "vol-gus",
    "vol-hana",
  ]),
  shift("wm-music", "winter-market", jan16("16:00"), jan16("18:00"), 1, 2),
  shift("wm-teardown", "winter-market", jan16("18:00"), jan16("20:00"), 2, 3, ["vol-ivan"]),
  // Park Cleanup: empty.
  shift("pc-north", "park-cleanup", jan23("14:00"), jan23("16:00"), 2, 4),
  shift("pc-south", "park-cleanup", jan23("14:00"), jan23("16:00"), 2, 4),
  shift("pc-lunch", "park-cleanup", jan23("15:00"), jan23("17:00"), 1, 2),
  shift("pc-sorting", "park-cleanup", jan23("16:00"), jan23("17:00"), 1, 2),
];

function window(id: string, volunteerId: string, start: string, end: string): Availability {
  return { id: `avail-${id}`, volunteerId, start, end };
}

export const draftDemoAvailability: readonly Availability[] = [
  // Ana: all of market day, nothing on cleanup day.
  window("ana-market", "vol-ana", jan16("13:00"), jan16("21:00")),
  // Fay: only her setup shift on market day; free all cleanup morning.
  window("fay-market", "vol-fay", jan16("14:00"), jan16("16:00")),
  window("fay-cleanup", "vol-fay", jan23("13:00"), jan23("18:00")),
  // Gus: only the stalls he is on; not around for cleanup.
  window("gus-market", "vol-gus", jan16("15:00"), jan16("18:00")),
  // Hana: all day both days.
  window("hana-market", "vol-hana", jan16("12:00"), jan16("22:00")),
  window("hana-cleanup", "vol-hana", jan23("12:00"), jan23("18:00")),
  // Ivan: evening on market day; cleanup from 14:00 to 17:00.
  window("ivan-market", "vol-ivan", jan16("17:00"), jan16("20:00")),
  window("ivan-cleanup", "vol-ivan", jan23("14:00"), jan23("17:00")),
  // Jo: covers setup but only part of stalls (partial overlap doesn't count); cleanup afternoon only.
  window("jo-market", "vol-jo", jan16("14:00"), jan16("17:00")),
  window("jo-cleanup", "vol-jo", jan23("15:30"), jan23("17:00")),
  // Kim: two touching windows that together cover music and teardown.
  window("kim-market-1", "vol-kim", jan16("16:00"), jan16("18:00")),
  window("kim-market-2", "vol-kim", jan16("18:00"), jan16("20:00")),
  // Lee: no availability at all, so never a valid pick.
];

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

function later(iso: string, ms: number): string {
  return ms === 0 ? iso : new Date(Date.parse(iso) + ms).toISOString();
}

/**
 * The demo shifts and availability as of `now`. The data above is dated January 2027; once market
 * day is less than a day away, everything moves forward by whole weeks (same weekday and times,
 * same overlaps) so the demo keeps working. Seeding and the in-memory repositories call this.
 */
export function draftDemoAt(now: string): {
  shifts: readonly Shift[];
  availability: readonly Availability[];
} {
  const firstStart = Math.min(...draftDemoShifts.map((s) => Date.parse(s.start)));
  const shortBy = Date.parse(now) + DAY_MS - firstStart;
  const offset = shortBy < 0 ? 0 : (Math.floor(shortBy / WEEK_MS) + 1) * WEEK_MS;
  return {
    shifts: draftDemoShifts.map((s) => ({
      ...s,
      start: later(s.start, offset),
      end: later(s.end, offset),
    })),
    availability: draftDemoAvailability.map((w) => ({
      ...w,
      start: later(w.start, offset),
      end: later(w.end, offset),
    })),
  };
}
