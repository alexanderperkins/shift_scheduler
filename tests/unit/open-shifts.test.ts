import { describe, expect, it } from "vitest";
import { openShifts } from "@/lib/domain/open-shifts";
import type { Shift } from "@/lib/domain/shift";

const NOW = "2026-12-05T10:00:00.000Z";
const at = (hhmm: string) => `2026-12-05T${hhmm}:00.000Z`;

function makeShift(id: string, start: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "evt-1",
    start: at(start),
    end: at("23:00"),
    minStaff: 1,
    maxStaff: 2,
    cancelled: false,
    assignedVolunteerIds: [],
    ...overrides,
  };
}

describe("openShifts", () => {
  it("returns the event's shifts that have not started and still have room, by start then id", () => {
    const shifts = [
      makeShift("late", "12:00"),
      makeShift("b-early", "11:00", { assignedVolunteerIds: ["vol-a"] }),
      makeShift("a-early", "11:00"),
    ];

    expect(openShifts(shifts, "evt-1", NOW).map((s) => s.id)).toEqual([
      "a-early",
      "b-early",
      "late",
    ]);
  });

  it("leaves out shifts of other events", () => {
    const shifts = [makeShift("mine", "11:00"), makeShift("other", "11:00", { eventId: "evt-2" })];

    expect(openShifts(shifts, "evt-1", NOW).map((s) => s.id)).toEqual(["mine"]);
  });

  it("leaves out cancelled shifts", () => {
    expect(openShifts([makeShift("gone", "11:00", { cancelled: true })], "evt-1", NOW)).toEqual([]);
  });

  it("leaves out a shift that starts exactly now, and one that already started", () => {
    const shifts = [
      makeShift("now", "10:00"),
      makeShift("past", "09:59"),
      makeShift("next", "10:01"),
    ];

    expect(openShifts(shifts, "evt-1", NOW).map((s) => s.id)).toEqual(["next"]);
  });

  it("leaves out a shift that is full (assigned is at least maxStaff)", () => {
    const shifts = [
      makeShift("full", "11:00", { maxStaff: 1, assignedVolunteerIds: ["vol-a"] }),
      makeShift("over", "11:00", { maxStaff: 1, assignedVolunteerIds: ["vol-a", "vol-b"] }),
      makeShift("room", "11:00", { maxStaff: 2, assignedVolunteerIds: ["vol-a"] }),
    ];

    expect(openShifts(shifts, "evt-1", NOW).map((s) => s.id)).toEqual(["room"]);
  });

  it("does not change its input", () => {
    const shifts = [makeShift("late", "12:00"), makeShift("early", "11:00")];
    const before = structuredClone(shifts);

    openShifts(shifts, "evt-1", NOW);

    expect(shifts).toEqual(before);
  });
});
