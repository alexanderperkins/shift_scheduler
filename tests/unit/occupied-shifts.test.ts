import { describe, expect, it } from "vitest";
import type { OrgEvent } from "@/lib/domain/event";
import { occupiedShifts } from "@/lib/domain/occupied-shifts";
import type { Shift } from "@/lib/domain/shift";

const ME = "vol-a";
const events: OrgEvent[] = [
  { id: "fair", orgId: "org-1", name: "Spring Fair", category: "COMMUNITY", address: null },
];

function makeShift(id: string, start: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "fair",
    start,
    end: "2026-12-20T20:00:00.000Z",
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: [ME],
    ...overrides,
  };
}

describe("occupiedShifts", () => {
  it("returns the shifts I'm signed up for, with their event name and times, ordered by start", () => {
    const result = occupiedShifts(
      [
        makeShift("late", "2026-12-20T15:00:00.000Z"),
        makeShift("early", "2026-12-20T09:00:00.000Z", { end: "2026-12-20T11:00:00.000Z" }),
      ],
      events,
      ME,
    );

    expect(result).toEqual([
      {
        id: "early",
        eventName: "Spring Fair",
        start: "2026-12-20T09:00:00.000Z",
        end: "2026-12-20T11:00:00.000Z",
      },
      {
        id: "late",
        eventName: "Spring Fair",
        start: "2026-12-20T15:00:00.000Z",
        end: "2026-12-20T20:00:00.000Z",
      },
    ]);
  });

  it("leaves out shifts I'm not on and cancelled shifts", () => {
    const result = occupiedShifts(
      [
        makeShift("theirs", "2026-12-20T09:00:00.000Z", { assignedVolunteerIds: ["vol-b"] }),
        makeShift("called-off", "2026-12-20T10:00:00.000Z", { cancelled: true }),
        makeShift("mine", "2026-12-20T11:00:00.000Z"),
      ],
      events,
      ME,
    );

    expect(result.map((s) => s.id)).toEqual(["mine"]);
  });

  it("still shows my shift when its event isn't in the list, with a generic name", () => {
    const [shift] = occupiedShifts(
      [makeShift("s1", "2026-12-20T09:00:00.000Z", { eventId: "other-org-event" })],
      events,
      ME,
    );

    expect(shift.eventName).toBe("Shift");
  });

  it("never includes other volunteers' ids", () => {
    const result = occupiedShifts(
      [makeShift("s1", "2026-12-20T09:00:00.000Z", { assignedVolunteerIds: [ME, "vol-secret"] })],
      events,
      ME,
    );

    expect(JSON.stringify(result)).not.toContain("vol-secret");
  });
});
