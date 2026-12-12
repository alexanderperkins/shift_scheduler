import { describe, expect, it } from "vitest";
import type { Shift } from "@/lib/domain/shift";
import { summarizeStaffing } from "@/lib/domain/staffing-summary";

function makeShift(id: string, assigned: number, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "e1",
    start: "2026-12-19T14:00:00.000Z",
    end: "2026-12-19T17:00:00.000Z",
    minStaff: 2,
    maxStaff: 4,
    cancelled: false,
    assignedVolunteerIds: Array.from({ length: assigned }, (_, i) => `v${i}`),
    ...overrides,
  };
}

describe("summarizeStaffing", () => {
  it("returns zeros for no shifts", () => {
    expect(summarizeStaffing([])).toEqual({
      understaffed: 0,
      covered: 0,
      overstaffed: 0,
      cancelled: 0,
      openSpots: 0,
    });
  });

  it("counts shifts by display status", () => {
    const summary = summarizeStaffing([
      makeShift("under", 1),
      makeShift("min", 2),
      makeShift("max", 4),
      makeShift("over", 5),
      makeShift("gone", 0, { cancelled: true }),
    ]);

    expect(summary).toMatchObject({ understaffed: 1, covered: 2, overstaffed: 1, cancelled: 1 });
  });

  it("counts open spots as the staff still needed to reach minStaff", () => {
    const summary = summarizeStaffing([
      makeShift("a", 0, { minStaff: 3 }),
      makeShift("b", 1, { minStaff: 2 }),
      makeShift("c", 5, { minStaff: 2 }),
    ]);

    expect(summary.openSpots).toBe(4);
  });

  it("ignores cancelled shifts when counting open spots", () => {
    expect(summarizeStaffing([makeShift("gone", 0, { cancelled: true })]).openSpots).toBe(0);
  });
});
