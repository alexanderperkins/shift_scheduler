import { describe, expect, it } from "vitest";
import type { AvailabilityWindow } from "@/lib/domain/availability";
import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";
import { createInMemoryDraftRunRepository } from "@/lib/repositories/in-memory-draft-run-repository";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryInvitationRepository } from "@/lib/repositories/in-memory-invitation-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";

const BEFORE = "2026-12-01T00:00:00.000Z";
const at = (hhmm: string) => `2026-12-05T${hhmm}:00.000Z`;

const EVENT: OrgEvent = {
  id: "evt-1",
  orgId: "org-1",
  name: "Fair",
  category: "OTHER",
  address: null,
};

function makeShift(id: string, start: string, end: string, ids: string[] = []): Shift {
  return {
    id,
    eventId: EVENT.id,
    start: at(start),
    end: at(end),
    minStaff: 1,
    maxStaff: 2,
    cancelled: false,
    assignedVolunteerIds: ids,
  };
}

const ALL_DAY: AvailabilityWindow[] = ["vol-a", "vol-b", "vol-c"].map((volunteerId) => ({
  volunteerId,
  start: at("00:00"),
  end: at("23:59"),
}));

async function saveRun(drafts: ReturnType<typeof createInMemoryDraftRunRepository>) {
  await saveRunFor(drafts, EVENT.id);
}

async function saveRunFor(
  drafts: ReturnType<typeof createInMemoryDraftRunRepository>,
  eventId: string,
) {
  await drafts.create({
    eventId,
    createdById: "user-organizer",
    model: "rule-based",
    inputTokens: 0,
    outputTokens: 0,
    accepted: [],
    rejected: [],
    createdAt: BEFORE,
  });
}

function setup(
  shifts: Shift[] = [makeShift("s1", "09:00", "11:00"), makeShift("s2", "10:00", "12:00")],
) {
  const shiftRepo = createInMemoryShiftRepository(shifts);
  const eventRepo = createInMemoryEventRepository([EVENT]);
  let n = 0;
  const drafts = createInMemoryDraftRunRepository({ newId: () => "run-1" });
  const repo = createInMemoryInvitationRepository(
    { shifts: shiftRepo, events: eventRepo, drafts },
    { newId: () => `id-${++n}` },
  );
  const send = (proposed: { shiftId: string; volunteerId: string }[], publish = false) =>
    repo.send({
      eventId: EVENT.id,
      proposed: proposed.map((p) => ({ ...p, reason: "fits" })),
      invitedById: "user-organizer",
      now: BEFORE,
      availability: ALL_DAY,
      volunteerIds: ["vol-a", "vol-b", "vol-c"],
      publish: publish ? { draftRunId: "run-1" } : null,
    });
  return { repo, shiftRepo, eventRepo, drafts, send };
}

describe("in-memory InvitationRepository", () => {
  it("sends an invitation for each proposal that passes, and rejects the rest", async () => {
    const { repo, send } = setup();
    const result = await send([
      { shiftId: "s1", volunteerId: "vol-a" },
      { shiftId: "s2", volunteerId: "vol-a" },
    ]);

    expect(result.sent).toEqual([
      {
        id: "id-1",
        shiftId: "s1",
        volunteerId: "vol-a",
        invitedById: "user-organizer",
        status: "pending",
        createdAt: BEFORE,
        respondedAt: null,
      },
    ]);
    expect(result.rejected.map((r) => r.rejection)).toEqual(["overlap"]);
    expect(await repo.listPending()).toEqual(result.sent);
    expect(await repo.listForVolunteer("vol-a")).toEqual(result.sent);
    expect(await repo.listForVolunteer("vol-b")).toEqual([]);
  });

  it("never invites the same volunteer to the same shift twice", async () => {
    const { send } = setup();
    await send([{ shiftId: "s1", volunteerId: "vol-a" }]);
    const again = await send([{ shiftId: "s1", volunteerId: "vol-a" }]);

    expect(again.sent).toEqual([]);
    expect(again.rejected[0].rejection).toBe("already-invited");
  });

  it("publishes the event only when asked", async () => {
    const { eventRepo, drafts, send } = setup();
    await saveRun(drafts);
    await send([{ shiftId: "s1", volunteerId: "vol-a" }]);
    expect((await eventRepo.get(EVENT.id))?.status ?? "DRAFT").toBe("DRAFT");

    await send([{ shiftId: "s1", volunteerId: "vol-b" }], true);
    expect((await eventRepo.get(EVENT.id))?.status).toBe("PUBLISHED");
  });

  it("marks the draft run published in the same step as the invitations", async () => {
    const { repo, drafts, send } = setup();
    await saveRun(drafts);

    const result = await send([{ shiftId: "s1", volunteerId: "vol-a" }], true);

    expect(result.alreadyPublished).toBe(false);
    expect((await drafts.latestForEvent(EVENT.id))?.publishedAt).toBe(BEFORE);
    expect(await repo.listPending()).toHaveLength(1);
  });

  it("sends nothing when the draft run was already published", async () => {
    const { repo, drafts, send } = setup();
    await saveRun(drafts);
    await send([{ shiftId: "s1", volunteerId: "vol-a" }], true);

    const again = await send([{ shiftId: "s1", volunteerId: "vol-b" }], true);

    expect(again).toEqual({ sent: [], rejected: [], alreadyPublished: true });
    expect((await repo.listPending()).map((i) => i.volunteerId)).toEqual(["vol-a"]);
  });

  it("accepting puts the volunteer on the shift and records the answer", async () => {
    const { repo, shiftRepo, send } = setup();
    const { sent } = await send([{ shiftId: "s1", volunteerId: "vol-a" }]);

    expect(await repo.accept(sent[0].id, "vol-a", at("08:00"))).toEqual({ allowed: true });
    expect((await shiftRepo.get("s1"))?.assignedVolunteerIds).toEqual(["vol-a"]);
    expect(await repo.listPending()).toEqual([]);
    expect((await repo.listForVolunteer("vol-a"))[0]).toMatchObject({
      status: "accepted",
      respondedAt: at("08:00"),
    });
  });

  it("refuses to let someone else answer, and keeps the invitation open", async () => {
    const { repo, send } = setup();
    const { sent } = await send([{ shiftId: "s1", volunteerId: "vol-a" }]);

    expect(await repo.accept(sent[0].id, "vol-b", BEFORE)).toEqual({
      allowed: false,
      reason: "not-found",
    });
    expect(await repo.decline(sent[0].id, "vol-b", BEFORE)).toEqual({
      allowed: false,
      reason: "not-found",
    });
    expect(await repo.accept("nope", "vol-a", BEFORE)).toMatchObject({ reason: "not-found" });
    expect(await repo.listPending()).toHaveLength(1);
  });

  it("keeps the invitation open when the sign-up checks now fail", async () => {
    const { repo, shiftRepo, send } = setup();
    const { sent } = await send([{ shiftId: "s1", volunteerId: "vol-a" }]);
    // Since the invitation, vol-a signed up for an overlapping shift.
    await shiftRepo.signUp("s2", "vol-a", BEFORE);

    expect(await repo.accept(sent[0].id, "vol-a", BEFORE)).toMatchObject({ reason: "overlap" });
    expect(await repo.listPending()).toHaveLength(1);
    expect((await shiftRepo.get("s1"))?.assignedVolunteerIds).toEqual([]);
  });

  it("declining frees the spot and can't be answered again", async () => {
    const { repo, send } = setup();
    const { sent } = await send([{ shiftId: "s1", volunteerId: "vol-a" }]);

    expect(await repo.decline(sent[0].id, "vol-a", BEFORE)).toEqual({ allowed: true });
    expect(await repo.listPending()).toEqual([]);
    expect(await repo.accept(sent[0].id, "vol-a", BEFORE)).toEqual({
      allowed: false,
      reason: "not-pending",
    });
  });

  it("removing a volunteer takes them off the shift and leaves them an unread notice", async () => {
    const { repo, shiftRepo } = setup([makeShift("s1", "09:00", "11:00", ["vol-a"])]);

    expect(await repo.removeVolunteer("s1", "vol-a", "user-organizer", BEFORE)).toEqual({
      allowed: true,
    });
    expect((await shiftRepo.get("s1"))?.assignedVolunteerIds).toEqual([]);
    expect(await repo.listNotices("vol-a")).toEqual([
      {
        id: "id-1",
        volunteerId: "vol-a",
        shiftId: "s1",
        removedById: "user-organizer",
        createdAt: BEFORE,
        read: false,
      },
    ]);

    await repo.markNoticesRead("vol-a");
    expect((await repo.listNotices("vol-a"))[0].read).toBe(true);
  });

  it("sends no notice when the volunteer can't be removed", async () => {
    const { repo } = setup();

    expect(await repo.removeVolunteer("s1", "vol-a", "user-organizer", BEFORE)).toEqual({
      allowed: false,
      reason: "not-assigned",
    });
    expect(await repo.listNotices("vol-a")).toEqual([]);
  });
});

describe("draft edits and publish markers", () => {
  it("saves edited proposals and marks a run published", async () => {
    const repo = createInMemoryDraftRunRepository({ newId: () => "run-1" });
    await repo.create({
      eventId: "evt-1",
      createdById: "user-organizer",
      model: "rule-based",
      inputTokens: 0,
      outputTokens: 0,
      accepted: [{ shiftId: "s1", volunteerId: "vol-a", reason: "fits" }],
      rejected: [],
      createdAt: BEFORE,
    });

    await repo.saveAccepted("run-1", [{ shiftId: "s1", volunteerId: "vol-b", reason: "picked" }]);
    expect(await repo.markPublished("run-1", at("08:00"))).toBe(true);

    expect(await repo.latestForEvent("evt-1")).toMatchObject({
      accepted: [{ shiftId: "s1", volunteerId: "vol-b", reason: "picked" }],
      publishedAt: at("08:00"),
    });
  });

  it("marks a run published only once, keeping the first time", async () => {
    const repo = createInMemoryDraftRunRepository({ newId: () => "run-1" });
    await saveRunFor(repo, "evt-1");
    await repo.markPublished("run-1", at("08:00"));

    expect(await repo.markPublished("run-1", at("09:00"))).toBe(false);
    expect(await repo.markPublished("no-such-run", at("09:00"))).toBe(false);
    expect((await repo.latestForEvent("evt-1"))?.publishedAt).toBe(at("08:00"));
  });
});
