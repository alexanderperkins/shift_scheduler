import { describe, expect, it } from "vitest";
import type { Availability } from "@/lib/domain/availability";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import {
  editDraft,
  inviteVolunteer,
  listEventInvitations,
  publishDraft,
  removeVolunteer,
  type PublishDeps,
} from "@/lib/organizer/publish-service";
import { createInMemoryAvailabilityRepository } from "@/lib/repositories/in-memory-availability-repository";
import { createInMemoryDraftRunRepository } from "@/lib/repositories/in-memory-draft-run-repository";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryInvitationRepository } from "@/lib/repositories/in-memory-invitation-repository";
import {
  createInMemoryOrgRepository,
  withInMemoryMemberships,
} from "@/lib/repositories/in-memory-org-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import { createInMemoryUserRepository } from "@/lib/repositories/in-memory-user-repository";
import { DEMO_ORG, seedEvents } from "@/lib/repositories/seed-events";
import { seedUserRecords } from "@/lib/repositories/seed-users";
import { organizer, signedOut, volunteer } from "../helpers/users";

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
  makeShift("fair-booth", "10:00", "12:00", { eventId: "spring-fair" }),
];

const AVAILABILITY: Availability[] = ["vol-ana", "vol-ben", "vol-eli"].map((volunteerId) => ({
  id: `w-${volunteerId}`,
  volunteerId,
  start: at("08:00"),
  end: at("18:00"),
}));

async function makeDeps(user: CurrentUser | null, withDraft = true) {
  const orgs = createInMemoryOrgRepository([DEMO_ORG], seedUserRecords, []);
  const events = createInMemoryEventRepository(seedEvents);
  const shifts = createInMemoryShiftRepository(SHIFTS);
  const drafts = createInMemoryDraftRunRepository({ newId: () => "run-1" });
  let n = 0;
  const deps: PublishDeps = {
    user,
    events,
    shifts,
    users: withInMemoryMemberships(createInMemoryUserRepository(seedUserRecords), orgs),
    availability: createInMemoryAvailabilityRepository(AVAILABILITY),
    drafts,
    invitations: createInMemoryInvitationRepository(
      { shifts, events, drafts },
      { newId: () => `inv-${++n}` },
    ),
    now: () => NOW,
  };
  if (withDraft) {
    await deps.drafts.create({
      eventId: "food-drive",
      createdById: "user-organizer",
      model: "rule-based",
      inputTokens: 0,
      outputTokens: 0,
      accepted: [
        { shiftId: "packing", volunteerId: "vol-ana", reason: "Free all day" },
        { shiftId: "sorting", volunteerId: "vol-ben", reason: "Free all day" },
      ],
      rejected: [],
      createdAt: NOW.toISOString(),
    });
  }
  return deps;
}

describe("editDraft", () => {
  it("removes a proposal", async () => {
    const deps = await makeDeps(organizer());

    expect(
      await editDraft(deps, { eventId: "food-drive", shiftId: "packing", volunteerId: "vol-ana" }),
    ).toEqual({ status: "saved" });
    expect((await deps.drafts.latestForEvent("food-drive"))?.accepted).toEqual([
      { shiftId: "sorting", volunteerId: "vol-ben", reason: "Free all day" },
    ]);
  });

  it("replaces a volunteer after re-running the checks", async () => {
    const deps = await makeDeps(organizer());

    expect(
      await editDraft(deps, {
        eventId: "food-drive",
        shiftId: "packing",
        volunteerId: "vol-ana",
        replaceWith: "vol-eli",
      }),
    ).toEqual({ status: "saved" });
    expect((await deps.drafts.latestForEvent("food-drive"))?.accepted[0]).toEqual({
      shiftId: "packing",
      volunteerId: "vol-eli",
      reason: "Chosen by the organizer",
    });
  });

  it("refuses a replacement that fails the checks and saves nothing", async () => {
    const deps = await makeDeps(organizer());

    expect(
      await editDraft(deps, {
        eventId: "food-drive",
        shiftId: "sorting",
        volunteerId: "vol-ben",
        replaceWith: "vol-eli",
      }),
    ).toEqual({ status: "rejected", rejection: "already-assigned" });
    expect((await deps.drafts.latestForEvent("food-drive"))?.accepted[1].volunteerId).toBe(
      "vol-ben",
    );
  });

  it("refuses edits to a published draft", async () => {
    const deps = await makeDeps(organizer());
    await publishDraft(deps, "food-drive");

    expect(
      await editDraft(deps, { eventId: "food-drive", shiftId: "packing", volunteerId: "vol-ana" }),
    ).toEqual({ status: "published" });
  });

  it("checks the role against the event's org", async () => {
    expect(
      await editDraft(await makeDeps(volunteer()), {
        eventId: "food-drive",
        shiftId: "packing",
        volunteerId: "vol-ana",
      }),
    ).toEqual({ status: "forbidden" });
    expect(
      await editDraft(await makeDeps(organizer("user-organizer", "org-other")), {
        eventId: "food-drive",
        shiftId: "packing",
        volunteerId: "vol-ana",
      }),
    ).toEqual({ status: "forbidden" });
  });
});

describe("publishDraft", () => {
  it("sends an invitation for every proposal, publishes the event, and assigns nobody", async () => {
    const deps = await makeDeps(organizer());

    expect(await publishDraft(deps, "food-drive")).toEqual({
      status: "published",
      sent: 2,
      rejected: [],
    });
    expect(
      (await deps.invitations.listPending()).map((i) => `${i.shiftId}:${i.volunteerId}`),
    ).toEqual(["packing:vol-ana", "sorting:vol-ben"]);
    expect((await deps.events.get("food-drive"))?.status).toBe("PUBLISHED");
    expect((await deps.shifts.get("packing"))?.assignedVolunteerIds).toEqual([]);
    expect((await deps.drafts.latestForEvent("food-drive"))?.publishedAt).toBe(NOW.toISOString());
  });

  it("publishes a draft only once", async () => {
    const deps = await makeDeps(organizer());
    await publishDraft(deps, "food-drive");

    expect(await publishDraft(deps, "food-drive")).toEqual({ status: "already-published" });
  });

  it("sends the invitations once when two publishes race", async () => {
    const deps = await makeDeps(organizer());

    const results = await Promise.all([
      publishDraft(deps, "food-drive"),
      publishDraft(deps, "food-drive"),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual(["already-published", "published"]);
    expect(await deps.invitations.listPending()).toHaveLength(2);
  });

  it("reports an event without a draft", async () => {
    expect(await publishDraft(await makeDeps(organizer(), false), "food-drive")).toEqual({
      status: "no-draft",
    });
  });

  it("refuses volunteers and signed-out users", async () => {
    expect(await publishDraft(await makeDeps(volunteer()), "food-drive")).toEqual({
      status: "forbidden",
    });
    expect(await publishDraft(await makeDeps(signedOut), "food-drive")).toEqual({
      status: "forbidden",
    });
    expect(await publishDraft(await makeDeps(organizer()), "nope")).toEqual({
      status: "not-found",
    });
  });
});

describe("inviteVolunteer", () => {
  it("invites a volunteer of the org by hand, with the same checks", async () => {
    const deps = await makeDeps(organizer(), false);

    expect(await inviteVolunteer(deps, { shiftId: "packing", volunteerId: "vol-ana" })).toEqual({
      status: "invited",
    });
    expect(await inviteVolunteer(deps, { shiftId: "packing", volunteerId: "vol-ana" })).toEqual({
      status: "rejected",
      rejection: "already-invited",
    });
    expect(await inviteVolunteer(deps, { shiftId: "packing", volunteerId: "outsider" })).toEqual({
      status: "rejected",
      rejection: "not-volunteer",
    });
  });

  it("lists the event's pending invitations for its organizers only", async () => {
    const deps = await makeDeps(organizer(), false);
    await inviteVolunteer(deps, { shiftId: "packing", volunteerId: "vol-ana" });
    await inviteVolunteer(deps, { shiftId: "fair-booth", volunteerId: "vol-ben" });

    const result = await listEventInvitations(deps, "food-drive");
    expect(result.status === "ok" && result.invitations.map((i) => i.volunteerId)).toEqual([
      "vol-ana",
    ]);
    expect(await listEventInvitations(await makeDeps(volunteer()), "food-drive")).toEqual({
      status: "forbidden",
    });
  });

  it("refuses non-organizers and unknown shifts", async () => {
    expect(
      await inviteVolunteer(await makeDeps(volunteer("vol-ana")), {
        shiftId: "packing",
        volunteerId: "vol-ana",
      }),
    ).toEqual({ status: "forbidden" });
    expect(
      await inviteVolunteer(await makeDeps(organizer()), { shiftId: 7, volunteerId: "vol-ana" }),
    ).toEqual({ status: "not-found" });
  });
});

describe("removeVolunteer", () => {
  it("takes the volunteer off the shift and leaves them a notice", async () => {
    const deps = await makeDeps(organizer(), false);

    expect(await removeVolunteer(deps, { shiftId: "sorting", volunteerId: "vol-eli" })).toEqual({
      status: "removed",
    });
    expect((await deps.shifts.get("sorting"))?.assignedVolunteerIds).toEqual([]);
    expect(await deps.invitations.listNotices("vol-eli")).toHaveLength(1);
  });

  it("reports someone who is not on the shift", async () => {
    expect(
      await removeVolunteer(await makeDeps(organizer(), false), {
        shiftId: "packing",
        volunteerId: "vol-eli",
      }),
    ).toEqual({ status: "blocked", reason: "not-assigned" });
  });

  it("refuses non-organizers", async () => {
    expect(
      await removeVolunteer(await makeDeps(volunteer("vol-eli")), {
        shiftId: "sorting",
        volunteerId: "vol-eli",
      }),
    ).toEqual({ status: "forbidden" });
  });
});
