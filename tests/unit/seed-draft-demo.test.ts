import { describe, expect, it } from "vitest";
import { validateDraft } from "@/lib/domain/draft";
import { planRuleBasedDraft } from "@/lib/domain/rule-based-draft";
import {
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
