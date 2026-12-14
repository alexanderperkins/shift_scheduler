import { describe, expect, it } from "vitest";
import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";
import { volunteerShiftRows } from "@/lib/volunteer/volunteer-shift-rows";

const ME = "vol-a";
const NOW = "2026-12-05T12:00:00.000Z";
const events: OrgEvent[] = [
  { id: "fair", orgId: "org-1", name: "Spring Fair", category: "COMMUNITY", address: null },
];

function makeShift(id: string, start: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "fair",
    start,
    end: "2026-12-05T20:00:00.000Z",
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: [],
    ...overrides,
  };
}

describe("volunteerShiftRows", () => {
  it("gives each shift its event name, spots left and whether it is mine or started", () => {
    const rows = volunteerShiftRows(
      [
        makeShift("open", "2026-12-05T13:00:00.000Z", { assignedVolunteerIds: ["vol-b"] }),
        makeShift("mine", "2026-12-05T11:00:00.000Z", { assignedVolunteerIds: [ME] }),
      ],
      events,
      ME,
      NOW,
    );

    expect(rows).toEqual([
      {
        shiftId: "mine",
        eventName: "Spring Fair",
        start: "2026-12-05T11:00:00.000Z",
        end: "2026-12-05T20:00:00.000Z",
        spotsLeft: 2,
        mine: true,
        started: true,
      },
      {
        shiftId: "open",
        eventName: "Spring Fair",
        start: "2026-12-05T13:00:00.000Z",
        end: "2026-12-05T20:00:00.000Z",
        spotsLeft: 2,
        mine: false,
        started: false,
      },
    ]);
  });

  it("marks a shift starting exactly now as started", () => {
    const [row] = volunteerShiftRows([makeShift("s1", NOW)], events, ME, NOW);

    expect(row.started).toBe(true);
  });

  it("never reports fewer than zero spots for an overstaffed shift", () => {
    const [row] = volunteerShiftRows(
      [
        makeShift("s1", "2026-12-05T13:00:00.000Z", {
          maxStaff: 1,
          assignedVolunteerIds: ["b", "c"],
        }),
      ],
      events,
      ME,
      NOW,
    );

    expect(row.spotsLeft).toBe(0);
  });

  it("leaves out cancelled shifts and orders by start, then id", () => {
    const rows = volunteerShiftRows(
      [
        makeShift("b", "2026-12-05T13:00:00.000Z"),
        makeShift("gone", "2026-12-05T12:30:00.000Z", { cancelled: true }),
        makeShift("a", "2026-12-05T13:00:00.000Z"),
        makeShift("early", "2026-12-05T09:00:00.000Z"),
      ],
      events,
      ME,
      NOW,
    );

    expect(rows.map((r) => r.shiftId)).toEqual(["early", "a", "b"]);
  });

  it("leaves out shifts whose event is not in the list", () => {
    const rows = volunteerShiftRows(
      [makeShift("s1", "2026-12-05T13:00:00.000Z", { eventId: "unknown" })],
      events,
      ME,
      NOW,
    );

    expect(rows).toEqual([]);
  });

  it("never includes other volunteers' ids", () => {
    const rows = volunteerShiftRows(
      [makeShift("s1", "2026-12-05T13:00:00.000Z", { assignedVolunteerIds: ["vol-secret"] })],
      events,
      ME,
      NOW,
    );

    expect(rows[0]).not.toHaveProperty("assignedVolunteerIds");
    expect(JSON.stringify(rows)).not.toContain("vol-secret");
  });
});
