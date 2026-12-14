import { describe, expect, it } from "vitest";
import type { AvailabilityWindow } from "@/lib/domain/availability";
import { validateDraft, type DraftValidationInput } from "@/lib/domain/draft";
import { planRuleBasedDraft } from "@/lib/domain/rule-based-draft";
import type { Shift } from "@/lib/domain/shift";

const EVENT = "evt-1";
const at = (hhmm: string) => `2026-12-05T${hhmm}:00.000Z`;

function makeShift(id: string, start: string, end: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: EVENT,
    start: at(start),
    end: at(end),
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: [],
    ...overrides,
  };
}

const allDay = (volunteerId: string): AvailabilityWindow => ({
  volunteerId,
  start: at("00:00"),
  end: at("23:59"),
});

function input(overrides: Partial<Omit<DraftValidationInput, "proposed">>) {
  return {
    eventId: EVENT,
    shifts: [],
    availability: ["vol-a", "vol-b", "vol-c"].map(allDay),
    volunteerIds: ["vol-a", "vol-b", "vol-c"],
    now: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const pairs = (proposed: readonly { shiftId: string; volunteerId: string }[]) =>
  proposed.map((p) => `${p.shiftId}:${p.volunteerId}`);

describe("planRuleBasedDraft", () => {
  it("fills each shift up to minStaff with available volunteers", () => {
    const shifts = [makeShift("setup", "09:00", "11:00", { minStaff: 2 })];

    expect(pairs(planRuleBasedDraft(input({ shifts })))).toEqual(["setup:vol-a", "setup:vol-b"]);
  });

  it("spreads shifts across volunteers, fewest shifts first", () => {
    const shifts = [
      makeShift("setup", "09:00", "11:00", { assignedVolunteerIds: ["vol-a"], minStaff: 2 }),
      makeShift("tickets", "12:00", "14:00"),
    ];

    expect(pairs(planRuleBasedDraft(input({ shifts })))).toEqual(["setup:vol-b", "tickets:vol-c"]);
  });

  it("only adds to open spots and leaves covered, cancelled and started shifts alone", () => {
    const shifts = [
      makeShift("covered", "09:00", "11:00", { assignedVolunteerIds: ["vol-a"] }),
      makeShift("cancelled", "12:00", "13:00", { cancelled: true }),
      makeShift("started", "07:00", "08:30"),
      makeShift("open", "14:00", "15:00"),
    ];

    expect(pairs(planRuleBasedDraft(input({ shifts, now: at("08:00") })))).toEqual(["open:vol-b"]);
  });

  it("skips volunteers who are not free or would be double-booked", () => {
    const shifts = [
      makeShift("setup", "09:00", "11:00"),
      makeShift("other", "09:00", "10:00", { eventId: "evt-2", assignedVolunteerIds: ["vol-a"] }),
    ];
    const availability = [allDay("vol-a"), allDay("vol-c")];

    expect(pairs(planRuleBasedDraft(input({ shifts, availability })))).toEqual(["setup:vol-c"]);
  });

  it("leaves a shift short when nobody fits", () => {
    const shifts = [makeShift("setup", "09:00", "11:00", { minStaff: 2 })];

    expect(pairs(planRuleBasedDraft(input({ shifts, availability: [allDay("vol-b")] })))).toEqual([
      "setup:vol-b",
    ]);
  });

  it("gives a reason for every assignment, and every assignment passes validateDraft", () => {
    const shifts = [
      makeShift("setup", "09:00", "11:00", { minStaff: 2 }),
      makeShift("tickets", "10:00", "12:00", { minStaff: 2 }),
    ];
    const base = input({ shifts });
    const proposed = planRuleBasedDraft(base);

    expect(proposed.every((p) => p.reason.length > 0)).toBe(true);
    expect(validateDraft({ ...base, proposed }).rejected).toEqual([]);
  });
});
