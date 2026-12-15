import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";
import { DRAFT_DEMO_ORG } from "@/lib/repositories/seed-draft-demo";

/**
 * Demo data for check-in and confirming hours (#18), in Draft Test Club, where Ana volunteers and the
 * demo organizer organizes. The other seed shifts are fixed dates in 2027, so none of them is ever open
 * for check-in during a demo; these are placed around `now` instead:
 *
 * - "shift-check-in-now": in progress (started on the last half hour, 3 hours long), Ana on it, no
 *   record yet, so she sees Check in on /volunteer/shifts.
 * - "shift-check-in-earlier": ended an hour before that, Ana checked in and out but nobody has confirmed
 *   it, so the organizer sees Confirm hours on the event page.
 *
 * Load it with checkInDemoAt(new Date().toISOString()) when the repositories (or the seed script) start.
 */
export const CHECK_IN_DEMO_EVENT: OrgEvent = {
  id: "check-in-demo",
  orgId: DRAFT_DEMO_ORG.id,
  name: "Check-in Demo",
  category: "COMMUNITY",
  address: "Copley Square, Boston, MA",
  description: "Test data for check-in and hours: one shift in progress, one that just ended.",
  status: "PUBLISHED",
};

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const iso = (ms: number) => new Date(ms).toISOString();

function demoShift(id: string, start: number): Shift {
  return {
    id,
    eventId: CHECK_IN_DEMO_EVENT.id,
    start: iso(start),
    end: iso(start + 3 * HOUR_MS),
    minStaff: 1,
    maxStaff: 4,
    cancelled: false,
    assignedVolunteerIds: ["vol-ana"],
  };
}

export function checkInDemoAt(now: string): {
  shifts: readonly Shift[];
  attendance: readonly AttendanceRecord[];
} {
  const halfHour = 30 * MINUTE_MS;
  const start = Math.floor(Date.parse(now) / halfHour) * halfHour;
  const earlierStart = start - 4 * HOUR_MS;
  return {
    shifts: [
      demoShift("shift-check-in-earlier", earlierStart),
      demoShift("shift-check-in-now", start),
    ],
    attendance: [
      {
        id: "att-check-in-earlier",
        volunteerId: "vol-ana",
        shiftId: "shift-check-in-earlier",
        checkIn: iso(earlierStart - 5 * MINUTE_MS),
        checkOut: iso(earlierStart + 3 * HOUR_MS + 2 * MINUTE_MS),
        confirmed: false,
      },
    ],
  };
}
