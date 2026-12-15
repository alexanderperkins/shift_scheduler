import { describe, expect, it, vi } from "vitest";
import { DraftAgentError, type DraftAgent, type DraftAgentInput } from "@/lib/ai/draft-agent";
import type { Availability } from "@/lib/domain/availability";
import type { ProposedAssignment } from "@/lib/domain/draft";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import { draftSchedule, loadLatestDraft, type DraftDeps } from "@/lib/organizer/draft-service";
import { createInMemoryAvailabilityRepository } from "@/lib/repositories/in-memory-availability-repository";
import { ruleBasedDraftAgent } from "@/lib/ai/rule-based-draft-agent";
import { createInMemoryDraftCooldownRepository } from "@/lib/repositories/in-memory-draft-cooldown-repository";
import { createInMemoryDraftRunRepository } from "@/lib/repositories/in-memory-draft-run-repository";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import type { ShiftInvitation } from "@/lib/domain/invitation";
import {
  createInMemoryOrgRepository,
  withInMemoryMemberships,
} from "@/lib/repositories/in-memory-org-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import { createInMemoryUserRepository } from "@/lib/repositories/in-memory-user-repository";
import { DEMO_ORG, seedEvents } from "@/lib/repositories/seed-events";
import { seedUserRecords } from "@/lib/repositories/seed-users";
import { organizer, orgAdmin, signedOut, volunteer } from "../helpers/users";

const at = (hhmm: string) => `2027-04-18T${hhmm}:00.000Z`;
const NOW = new Date("2027-04-01T12:00:00.000Z");

function makeShift(id: string, start: string, end: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "food-drive",
    start: at(start),
    end: at(end),
    minStaff: 1,
    maxStaff: 2,
    cancelled: false,
    assignedVolunteerIds: [],
    ...overrides,
  };
}

const SHIFTS = [
  makeShift("sorting", "09:00", "11:00", { assignedVolunteerIds: ["vol-eli"] }),
  makeShift("packing", "11:00", "13:00"),
  makeShift("fair-booth", "10:00", "12:00", {
    eventId: "spring-fair",
    assignedVolunteerIds: ["vol-ben"],
  }),
];

const AVAILABILITY: Availability[] = [
  { id: "w-ana", volunteerId: "vol-ana", start: at("08:00"), end: at("18:00") },
  { id: "w-ben", volunteerId: "vol-ben", start: at("08:00"), end: at("18:00") },
  // Not a member of the demo org: must never reach the drafter.
  { id: "w-out", volunteerId: "outsider", start: at("08:00"), end: at("18:00") },
];

const PROPOSED: ProposedAssignment[] = [
  { shiftId: "packing", volunteerId: "vol-ana", reason: "Free all day" },
  { shiftId: "sorting", volunteerId: "vol-ben", reason: "Free all day" },
];

function fakeAgent(proposed = PROPOSED) {
  const seen: DraftAgentInput[] = [];
  const agent: DraftAgent = {
    usesApi: true,
    async draft(input) {
      seen.push(input);
      return { proposed, model: "claude-opus-5-5", inputTokens: 900, outputTokens: 120 };
    },
  };
  return { agent, seen };
}

function makeDeps(
  user: CurrentUser | null,
  agent: DraftAgent = fakeAgent().agent,
  pending: ShiftInvitation[] = [],
) {
  const orgs = createInMemoryOrgRepository([DEMO_ORG], seedUserRecords, []);
  let n = 0;
  const deps: DraftDeps = {
    user,
    events: createInMemoryEventRepository(seedEvents),
    shifts: createInMemoryShiftRepository(SHIFTS),
    users: withInMemoryMemberships(createInMemoryUserRepository(seedUserRecords), orgs),
    orgs,
    availability: createInMemoryAvailabilityRepository(AVAILABILITY),
    drafts: createInMemoryDraftRunRepository({ newId: () => `run-${++n}` }),
    cooldowns: createInMemoryDraftCooldownRepository(),
    agent,
    invitations: { listPending: async () => pending },
    now: () => NOW,
  };
  return deps;
}

describe("draftSchedule", () => {
  it("treats pending invitations as taken spots (#17)", async () => {
    const pending: ShiftInvitation = {
      id: "inv-1",
      shiftId: "packing",
      volunteerId: "vol-ana",
      invitedById: "user-organizer",
      status: "pending",
      createdAt: NOW.toISOString(),
      respondedAt: null,
    };
    const { agent, seen } = fakeAgent();
    const result = await draftSchedule(makeDeps(organizer(), agent, [pending]), "food-drive");

    expect(seen[0].shifts.find((s) => s.id === "packing")?.assignedVolunteerIds).toEqual([
      "vol-ana",
    ]);
    expect(result.status === "saved" && result.run.rejected[0]).toMatchObject({
      shiftId: "packing",
      volunteerId: "vol-ana",
      rejection: "already-invited",
    });
  });

  it("drafts with org-scoped data, validates every proposal and saves the run", async () => {
    const { agent, seen } = fakeAgent();
    const deps = makeDeps(organizer(), agent);

    const result = await draftSchedule(deps, "food-drive");

    expect(result).toEqual({
      status: "saved",
      run: {
        id: "run-1",
        eventId: "food-drive",
        createdById: "user-organizer",
        model: "claude-opus-5-5",
        inputTokens: 900,
        outputTokens: 120,
        accepted: [PROPOSED[0]],
        // Ben is on the fair booth 10:00 to 12:00, which overlaps sorting.
        rejected: [{ ...PROPOSED[1], rejection: "overlap", conflictingShiftIds: ["fair-booth"] }],
        createdAt: NOW.toISOString(),
      },
    });
    expect(await deps.drafts.latestForEvent("food-drive")).toEqual(
      result.status === "saved" ? result.run : null,
    );

    const input = seen[0];
    expect(input?.eventId).toBe("food-drive");
    expect(input?.eventName).toBe("Food Drive");
    expect(input?.now).toBe(NOW.toISOString());
    expect(input?.volunteers.map((v) => v.name)).toEqual(["Ana", "Ben", "Cho", "Dev", "Eli"]);
    expect(input?.volunteerIds).toEqual(["vol-ana", "vol-ben", "vol-cho", "vol-dev", "vol-eli"]);
    expect(input?.availability.map((w) => w.volunteerId)).toEqual(["vol-ana", "vol-ben"]);
    expect(input?.shifts.map((s) => s.id).sort()).toEqual(["fair-booth", "packing", "sorting"]);
  });

  it("refuses a second paid draft of the event within a minute, without calling the drafter", async () => {
    const { agent, seen } = fakeAgent();
    const deps = makeDeps(organizer(), agent);
    await draftSchedule(deps, "food-drive");

    expect(
      await draftSchedule({ ...deps, now: () => new Date(NOW.getTime() + 15_000) }, "food-drive"),
    ).toEqual({ status: "cooling-down", retryAfterSeconds: 45 });
    expect(seen).toHaveLength(1);
    expect(
      (await draftSchedule({ ...deps, now: () => new Date(NOW.getTime() + 60_000) }, "food-drive"))
        .status,
    ).toBe("saved");
  });

  it("starts the cooldown even when the paid draft fails", async () => {
    const draft = vi.fn<DraftAgent["draft"]>(async () => {
      throw new DraftAgentError("Claude did not finish the draft.");
    });
    const deps = makeDeps(organizer(), { usesApi: true, draft });
    await draftSchedule(deps, "food-drive");

    expect(await draftSchedule(deps, "food-drive")).toEqual({
      status: "cooling-down",
      retryAfterSeconds: 60,
    });
    expect(draft).toHaveBeenCalledTimes(1);
  });

  it("runs only one of two paid drafts sent at the same moment", async () => {
    const { agent, seen } = fakeAgent();
    const deps = makeDeps(organizer(), agent);

    const results = await Promise.all([
      draftSchedule(deps, "food-drive"),
      draftSchedule(deps, "food-drive"),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual(["cooling-down", "saved"]);
    expect(seen).toHaveLength(1);
  });

  it("never makes anyone wait for the free rule-based drafter", async () => {
    const deps = makeDeps(organizer(), ruleBasedDraftAgent);
    await draftSchedule(deps, "food-drive");

    expect((await draftSchedule(deps, "food-drive")).status).toBe("saved");
  });

  it("checks the role before the cooldown", async () => {
    const deps = makeDeps(organizer());
    await draftSchedule(deps, "food-drive");

    expect(await draftSchedule({ ...deps, user: volunteer() }, "food-drive")).toEqual({
      status: "forbidden",
    });
  });

  it("never signs anyone up: shifts are unchanged after a draft", async () => {
    const deps = makeDeps(orgAdmin());
    const before = await deps.shifts.listAll();

    await draftSchedule(deps, "food-drive");

    expect(await deps.shifts.listAll()).toEqual(before);
  });

  it.each([
    ["a volunteer", volunteer("vol-ana")],
    ["a signed-out visitor", signedOut],
    ["an organizer of another org", organizer("user-organizer", "org-other")],
  ])("forbids %s and never runs the drafter", async (_label, user) => {
    const draft = vi.fn<DraftAgent["draft"]>();
    const deps = makeDeps(user, { usesApi: true, draft });

    expect(await draftSchedule(deps, "food-drive")).toEqual({ status: "forbidden" });
    expect(draft).not.toHaveBeenCalled();
    expect(await deps.drafts.latestForEvent("food-drive")).toBeNull();
  });

  it.each([["no-such-event"], [42], [undefined]])(
    "reports not-found for event id %j",
    async (eventId) => {
      expect(await draftSchedule(makeDeps(organizer()), eventId)).toEqual({ status: "not-found" });
    },
  );

  it("reports a failed draft and saves nothing", async () => {
    const deps = makeDeps(organizer(), {
      usesApi: true,
      async draft() {
        throw new DraftAgentError("Claude declined to draft this schedule.");
      },
    });

    expect(await draftSchedule(deps, "food-drive")).toEqual({
      status: "failed",
      message: "Claude declined to draft this schedule.",
    });
    expect(await deps.drafts.latestForEvent("food-drive")).toBeNull();
  });

  it("does not swallow unexpected errors", async () => {
    const deps = makeDeps(organizer(), {
      usesApi: true,
      async draft() {
        throw new TypeError("bug");
      },
    });

    await expect(draftSchedule(deps, "food-drive")).rejects.toThrow("bug");
  });
});

describe("loadLatestDraft", () => {
  it("returns the event's newest draft to its organizers", async () => {
    const deps = makeDeps(organizer());
    await draftSchedule(deps, "food-drive");

    const result = await loadLatestDraft(deps, "food-drive");

    expect(result.status).toBe("ok");
    expect(result.status === "ok" && result.run?.id).toBe("run-1");
  });

  it("returns null before the first draft", async () => {
    expect(await loadLatestDraft(makeDeps(organizer()), "food-drive")).toEqual({
      status: "ok",
      run: null,
    });
  });

  it("hides drafts from volunteers", async () => {
    const deps = makeDeps(organizer());
    await draftSchedule(deps, "food-drive");

    expect(await loadLatestDraft({ ...deps, user: volunteer("vol-ana") }, "food-drive")).toEqual({
      status: "forbidden",
    });
  });
});
