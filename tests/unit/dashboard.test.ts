import { describe, expect, it } from "vitest";
import { buildDashboard, type DashboardInput } from "@/lib/domain/dashboard";
import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";

const at = (day: number, hhmm: string) => `2026-12-${String(day).padStart(2, "0")}T${hhmm}:00.000Z`;
const NOW = at(10, "12:00");

function makeEvent(id: string, name: string): OrgEvent {
  return { id, orgId: "org-1", name, category: "OTHER", address: null };
}

function makeShift(
  id: string,
  start: string,
  end: string,
  volunteerIds: readonly string[] = [],
  overrides: Partial<Shift> = {},
): Shift {
  return {
    id,
    eventId: "fair",
    start,
    end,
    minStaff: 1,
    maxStaff: 2,
    cancelled: false,
    assignedVolunteerIds: volunteerIds,
    ...overrides,
  };
}

const EVENTS = [makeEvent("fair", "Spring Fair"), makeEvent("drive", "Food Drive")];

function run(overrides: Partial<DashboardInput>) {
  return buildDashboard({ events: EVENTS, shifts: [], now: NOW, ...overrides });
}

describe("buildDashboard: which shifts are listed", () => {
  it("lists the org's upcoming shifts in start order with their event name", () => {
    const shifts = [
      makeShift("late", at(11, "15:00"), at(11, "17:00"), ["vol-a"], { eventId: "drive" }),
      makeShift("early", at(11, "09:00"), at(11, "11:00"), ["vol-b"]),
    ];

    const rows = run({ shifts }).rows;

    expect(rows.map((r) => [r.shift.id, r.eventName])).toEqual([
      ["early", "Spring Fair"],
      ["late", "Food Drive"],
    ]);
  });

  it("leaves out shifts that have already ended, but keeps one in progress", () => {
    const shifts = [
      makeShift("ended", at(10, "09:00"), at(10, "12:00")),
      makeShift("in-progress", at(10, "11:00"), at(10, "13:00")),
    ];

    expect(run({ shifts }).rows.map((r) => r.shift.id)).toEqual(["in-progress"]);
  });

  it("lists past shifts too when includePast is set", () => {
    const shifts = [makeShift("ended", at(1, "09:00"), at(1, "12:00"))];

    expect(run({ shifts, includePast: true }).rows.map((r) => r.shift.id)).toEqual(["ended"]);
  });

  it("leaves out cancelled shifts and shifts of other orgs' events", () => {
    const shifts = [
      makeShift("cancelled", at(11, "09:00"), at(11, "11:00"), [], { cancelled: true }),
      makeShift("foreign", at(11, "09:00"), at(11, "11:00"), [], { eventId: "other-org-event" }),
    ];

    expect(run({ shifts }).rows).toEqual([]);
  });
});

describe("buildDashboard: staffing status", () => {
  it("gives each shift its staffing status and counts them", () => {
    const shifts = [
      makeShift("under", at(11, "09:00"), at(11, "10:00"), []),
      makeShift("min", at(11, "10:00"), at(11, "11:00"), ["vol-a"]),
      makeShift("max", at(11, "11:00"), at(11, "12:00"), ["vol-a", "vol-b"]),
      makeShift("over", at(11, "12:00"), at(11, "13:00"), ["vol-a", "vol-b", "vol-c"]),
    ];

    const dashboard = run({ shifts });

    expect(dashboard.rows.map((r) => [r.shift.id, r.status])).toEqual([
      ["under", "understaffed"],
      ["min", "covered"],
      ["max", "covered"],
      ["over", "overstaffed"],
    ]);
    expect(dashboard.counts).toEqual({ understaffed: 1, covered: 2, overstaffed: 1 });
  });

  it("totals the open spots still needed to reach minStaff", () => {
    const shifts = [
      makeShift("a", at(11, "09:00"), at(11, "10:00"), ["vol-a"], { minStaff: 3, maxStaff: 4 }),
      makeShift("b", at(11, "10:00"), at(11, "11:00"), ["vol-a", "vol-b", "vol-c"]),
    ];

    expect(run({ shifts }).openSpots).toBe(2);
  });
});

describe("buildDashboard: double-bookings", () => {
  it("flags both shifts of a double-booked volunteer, each naming the other shift", () => {
    const shifts = [
      makeShift("tickets", at(11, "15:00"), at(11, "18:00"), ["vol-ben"]),
      makeShift("booth", at(11, "16:00"), at(11, "19:00"), ["vol-ben"], { eventId: "drive" }),
    ];

    const [tickets, booth] = run({ shifts }).rows;

    expect(tickets.conflicts).toEqual([
      {
        volunteerId: "vol-ben",
        otherShiftId: "booth",
        otherShift: { eventName: "Food Drive", start: at(11, "16:00"), end: at(11, "19:00") },
      },
    ]);
    expect(booth.conflicts.map((c) => c.otherShiftId)).toEqual(["tickets"]);
    expect(run({ shifts }).conflictCount).toBe(1);
  });

  it("does not flag back-to-back shifts", () => {
    const shifts = [
      makeShift("a", at(11, "09:00"), at(11, "11:00"), ["vol-a"]),
      makeShift("b", at(11, "11:00"), at(11, "13:00"), ["vol-a"]),
    ];

    expect(run({ shifts }).rows.flatMap((r) => r.conflicts)).toEqual([]);
  });

  it("ignores cancelled shifts when looking for double-bookings", () => {
    const shifts = [
      makeShift("a", at(11, "09:00"), at(11, "11:00"), ["vol-a"]),
      makeShift("b", at(11, "10:00"), at(11, "12:00"), ["vol-a"], { cancelled: true }),
    ];

    const dashboard = run({ shifts });

    expect(dashboard.rows[0].conflicts).toEqual([]);
    expect(dashboard.conflictCount).toBe(0);
  });

  it("flags a clash with another org's shift without revealing that shift's details", () => {
    const shifts = [
      makeShift("ours", at(11, "09:00"), at(11, "11:00"), ["vol-a"]),
      makeShift("theirs", at(11, "10:00"), at(11, "12:00"), ["vol-a"], {
        eventId: "other-org-event",
      }),
    ];

    expect(run({ shifts }).rows[0].conflicts).toEqual([
      { volunteerId: "vol-a", otherShiftId: null, otherShift: null },
    ]);
  });

  it("counts each double-booking once even when both shifts are listed", () => {
    const shifts = [
      makeShift("a", at(11, "09:00"), at(11, "11:00"), ["vol-a", "vol-b"]),
      makeShift("b", at(11, "10:00"), at(11, "12:00"), ["vol-a", "vol-b"]),
    ];

    expect(run({ shifts }).conflictCount).toBe(2);
  });

  it("does not change its inputs", () => {
    const shifts = [
      makeShift("b", at(11, "10:00"), at(11, "12:00"), ["vol-a"]),
      makeShift("a", at(11, "09:00"), at(11, "11:00"), ["vol-a"]),
    ];
    const before = structuredClone(shifts);

    run({ shifts });

    expect(shifts).toEqual(before);
  });
});
