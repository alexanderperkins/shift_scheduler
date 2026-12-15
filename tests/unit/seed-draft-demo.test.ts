import { describe, expect, it } from "vitest";
import { validateDraft } from "@/lib/domain/draft";
import { planRuleBasedDraft } from "@/lib/domain/rule-based-draft";
import {
  draftDemoAt,
  draftDemoAvailability,
  draftDemoMemberships,
  draftDemoShifts,
} from "@/lib/repositories/seed-draft-demo";

const NOW = "2026-12-14T12:00:00.000Z";
const volunteerIds = draftDemoMemberships
  .filter((m) => m.role === "VOLUNTEER")
  .map((m) => m.userId);

function draft(eventId: string) {
  const input = {
    eventId,
    shifts: draftDemoShifts,
    availability: draftDemoAvailability,
    volunteerIds,
    now: NOW,
  };
  return { input, proposed: planRuleBasedDraft(input) };
}

const pairs = (list: readonly { shiftId: string; volunteerId: string }[]) =>
  list.map((p) => `${p.shiftId}:${p.volunteerId}`);

describe("Draft Test Club demo data", () => {
  it("only assigns its own volunteers, and every shift starts short", () => {
    for (const shift of draftDemoShifts) {
      expect(shift.assignedVolunteerIds.every((id) => volunteerIds.includes(id))).toBe(true);
      expect(shift.assignedVolunteerIds.length).toBeLessThan(shift.minStaff);
    }
  });

  it("gives the rule-based drafter open spots to fill on both events, never with Lee", () => {
    const market = draft("winter-market");
    const cleanup = draft("park-cleanup");

    // Stalls stays short: Jo's window only partly covers it, and Ana is already used on setup.
    expect(pairs(market.proposed)).toEqual([
      "wm-setup:vol-ana",
      "wm-music:vol-kim",
      "wm-teardown:vol-ana",
    ]);
    expect(pairs(cleanup.proposed)).toEqual([
      "pc-north:vol-fay",
      "pc-north:vol-hana",
      "pc-south:vol-ivan",
      "pc-sorting:vol-jo",
    ]);
    for (const { input, proposed } of [market, cleanup]) {
      expect(validateDraft({ ...input, proposed }).rejected).toEqual([]);
      expect(proposed.some((p) => p.volunteerId === "vol-lee")).toBe(false);
    }
  });
});

describe("draftDemoAt: keeping the demo in the future", () => {
  it("leaves the data as written while market day is more than a day away", () => {
    expect(draftDemoAt("2027-01-15T13:59:00.000Z")).toEqual({
      shifts: draftDemoShifts,
      availability: draftDemoAvailability,
    });
  });

  it("moves every shift and window forward by whole weeks once market day is a day away or past", () => {
    const { shifts, availability } = draftDemoAt("2027-01-20T00:00:00.000Z");
    const week = 7 * 24 * 60 * 60 * 1000;
    const moved = (iso: string) => new Date(Date.parse(iso) + week).toISOString();

    expect(shifts).toEqual(
      draftDemoShifts.map((s) => ({ ...s, start: moved(s.start), end: moved(s.end) })),
    );
    expect(availability).toEqual(
      draftDemoAvailability.map((w) => ({ ...w, start: moved(w.start), end: moved(w.end) })),
    );
  });

  it("moves far enough that every shift is still in the future, months later", () => {
    const now = "2027-09-03T08:00:00.000Z";
    const { shifts } = draftDemoAt(now);

    expect(shifts.every((s) => Date.parse(s.start) > Date.parse(now) + 24 * 60 * 60 * 1000)).toBe(
      true,
    );
    expect(new Date(shifts[0]!.start).getUTCDay()).toBe(
      new Date(draftDemoShifts[0]!.start).getUTCDay(),
    );
  });

  it("gives the rule-based drafter the same picks after moving", () => {
    const now = "2027-03-01T00:00:00.000Z";
    const { shifts, availability } = draftDemoAt(now);
    const input = { eventId: "winter-market", shifts, availability, volunteerIds, now };

    expect(pairs(planRuleBasedDraft(input))).toEqual(pairs(draft("winter-market").proposed));
  });
});
