import { describe, expect, it, vi } from "vitest";
import type { OrgEvent } from "@/lib/domain/event";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import { loadHome, type HomeDeps } from "@/lib/home/home-service";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";

const NOW = new Date("2026-12-19T12:00:00.000Z");
const at = (hhmm: string) => `2026-12-20T${hhmm}:00.000Z`;

const events: OrgEvent[] = [
  { id: "fair", orgId: "org-a", name: "Winter Fair", category: "COMMUNITY", address: "1 Main St" },
  { id: "pantry", orgId: "org-b", name: "Pantry Night", category: "HEALTH", address: null },
  { id: "gala", orgId: "org-z", name: "Other Org Gala", category: "OTHER", address: "Secret Hall" },
];

function shift(
  id: string,
  eventId: string,
  start: string,
  end: string,
  volunteers: string[],
): Shift {
  return {
    id,
    eventId,
    start,
    end,
    minStaff: 2,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: volunteers,
  };
}

const shifts: Shift[] = [
  shift("fair-am", "fair", at("09:00"), at("12:00"), ["me"]),
  shift("pantry-pm", "pantry", at("13:00"), at("15:00"), ["me", "ben"]),
  shift("pantry-ben", "pantry", at("16:00"), at("18:00"), ["ben"]),
  shift("gala-me", "gala", at("19:00"), at("21:00"), ["me", "ben"]),
];

const me: CurrentUser = {
  id: "me",
  name: "Me",
  memberships: [
    { orgId: "org-a", role: "ORGANIZER" },
    { orgId: "org-b", role: "VOLUNTEER" },
  ],
  orgId: "org-a",
  role: "ORGANIZER",
};

function deps(over: Partial<HomeDeps> = {}): HomeDeps {
  return {
    user: me,
    events: createInMemoryEventRepository(events),
    shifts: createInMemoryShiftRepository(shifts),
    now: () => NOW,
    hasAvailability: async () => true,
    ...over,
  };
}

describe("loadHome", () => {
  it("loads both sections for a user who organizes one org and volunteers in another", async () => {
    const home = await loadHome(deps());

    expect(home.managedOrgs?.map((o) => o.orgId)).toEqual(["org-a"]);
    expect(home.managedOrgs?.[0].events.map((e) => e.id)).toEqual(["fair"]);
    expect(home.upcomingShifts?.map((s) => s.shiftId)).toEqual(["fair-am", "pantry-pm"]);
  });

  it("never returns another user's shifts or another org's events", async () => {
    const home = await loadHome(deps());
    const json = JSON.stringify(home);

    expect(home.upcomingShifts?.map((s) => s.shiftId)).not.toContain("pantry-ben");
    expect(json).not.toContain("gala");
    expect(json).not.toContain("Other Org Gala");
    expect(json).not.toContain("Secret Hall");
    // No volunteer ids leave the server: the page gets counts, not who is double-booked.
    expect(json).not.toContain("ben");
  });

  it("only reads events of orgs the user belongs to", async () => {
    const repo = createInMemoryEventRepository(events);
    const listByOrg = vi.spyOn(repo, "listByOrg");

    await loadHome(deps({ events: repo }));

    expect(listByOrg.mock.calls.map(([orgId]) => orgId).sort()).toEqual(["org-a", "org-b"]);
  });

  it("asks for the current user's availability and prompts when none is saved", async () => {
    const hasAvailability = vi.fn(async () => false);

    const home = await loadHome(deps({ hasAvailability }));

    expect(hasAvailability).toHaveBeenCalledWith("me");
    expect(home.showAvailabilityPrompt).toBe(true);
  });
});
