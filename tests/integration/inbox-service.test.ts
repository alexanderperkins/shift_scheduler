import { describe, expect, it } from "vitest";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import { createInMemoryDraftRunRepository } from "@/lib/repositories/in-memory-draft-run-repository";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryInvitationRepository } from "@/lib/repositories/in-memory-invitation-repository";
import { createInMemoryOrgRepository } from "@/lib/repositories/in-memory-org-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import { DEMO_ORG, seedEvents } from "@/lib/repositories/seed-events";
import { seedUserRecords } from "@/lib/repositories/seed-users";
import {
  countUnread,
  loadInbox,
  markInboxRead,
  respondToInvitation,
  type InboxDeps,
} from "@/lib/volunteer/inbox-service";
import { signedOut, volunteer } from "../helpers/users";

const at = (hhmm: string) => `2027-04-18T${hhmm}:00.000Z`;
const NOW = new Date("2027-04-01T12:00:00.000Z");

function makeShift(id: string, start: string, end: string, ids: string[] = []): Shift {
  return {
    id,
    eventId: "food-drive",
    start: at(start),
    end: at(end),
    minStaff: 1,
    maxStaff: 2,
    cancelled: false,
    assignedVolunteerIds: ids,
  };
}

async function makeDeps(user: CurrentUser | null) {
  const events = createInMemoryEventRepository(seedEvents);
  const shifts = createInMemoryShiftRepository([
    makeShift("packing", "11:00", "13:00"),
    makeShift("sorting", "09:00", "11:00", ["vol-ana"]),
  ]);
  let n = 0;
  const invitations = createInMemoryInvitationRepository(
    { shifts, events, drafts: createInMemoryDraftRunRepository() },
    { newId: () => `id-${++n}` },
  );
  await invitations.send({
    eventId: "food-drive",
    proposed: [{ shiftId: "packing", volunteerId: "vol-ana", reason: "fits" }],
    invitedById: "user-organizer",
    now: NOW.toISOString(),
    availability: [{ volunteerId: "vol-ana", start: at("00:00"), end: at("23:59") }],
    volunteerIds: ["vol-ana"],
    publish: null,
  });
  await invitations.removeVolunteer("sorting", "vol-ana", "user-organizer", NOW.toISOString());
  const deps: InboxDeps = {
    user,
    events,
    shifts,
    invitations,
    orgs: createInMemoryOrgRepository([DEMO_ORG], seedUserRecords, []),
    now: () => NOW,
  };
  return deps;
}

describe("loadInbox", () => {
  it("shows the volunteer's open invitations and removal notices, with names and times", async () => {
    const result = await loadInbox(await makeDeps(volunteer("vol-ana")));

    expect(result).toEqual({
      status: "ok",
      unreadCount: 2,
      invitations: [
        {
          id: "id-1",
          eventName: "Food Drive",
          start: at("11:00"),
          end: at("13:00"),
          invitedByName: "Olivia Organizer",
        },
      ],
      answered: [],
      notices: [
        {
          id: "id-2",
          eventName: "Food Drive",
          start: at("09:00"),
          end: at("11:00"),
          read: false,
        },
      ],
    });
  });

  it("shows nothing of other volunteers' invitations", async () => {
    const result = await loadInbox(await makeDeps(volunteer("vol-ben")));

    expect(result).toEqual({
      status: "ok",
      unreadCount: 0,
      invitations: [],
      answered: [],
      notices: [],
    });
  });

  it("needs a signed-in user", async () => {
    expect(await loadInbox(await makeDeps(signedOut))).toEqual({ status: "signed-out" });
    expect(await countUnread(await makeDeps(signedOut))).toBe(0);
  });
});

describe("countUnread and markInboxRead", () => {
  it("counts open invitations and unread notices, and reading clears the notices", async () => {
    const deps = await makeDeps(volunteer("vol-ana"));
    expect(await countUnread(deps)).toBe(2);

    await markInboxRead(deps);

    expect(await countUnread(deps)).toBe(1);
  });
});

describe("respondToInvitation", () => {
  it("accepting puts the volunteer on the shift", async () => {
    const deps = await makeDeps(volunteer("vol-ana"));

    expect(await respondToInvitation(deps, "id-1", "accept")).toEqual({ status: "accepted" });
    expect((await deps.shifts.get("packing"))?.assignedVolunteerIds).toEqual(["vol-ana"]);
    expect(await countUnread(deps)).toBe(1);
  });

  it("declining frees the spot", async () => {
    const deps = await makeDeps(volunteer("vol-ana"));

    expect(await respondToInvitation(deps, "id-1", "decline")).toEqual({ status: "declined" });
    expect(await deps.invitations.listPending()).toEqual([]);
  });

  it("keeps answered invitations to upcoming shifts in the inbox, so the answer stays visible", async () => {
    const deps = await makeDeps(volunteer("vol-ana"));
    await respondToInvitation(deps, "id-1", "accept");

    const inbox = await loadInbox(deps);

    expect(inbox.status === "ok" && inbox.invitations).toEqual([]);
    expect(inbox.status === "ok" && inbox.answered).toEqual([
      {
        id: "id-1",
        eventName: "Food Drive",
        start: at("11:00"),
        end: at("13:00"),
        status: "accepted",
      },
    ]);
  });

  it("only the invited volunteer can answer", async () => {
    const deps = await makeDeps(volunteer("vol-ben"));

    expect(await respondToInvitation(deps, "id-1", "accept")).toEqual({ status: "not-found" });
    expect(await deps.invitations.listPending()).toHaveLength(1);
  });

  it("refuses someone who is no longer a volunteer of the org", async () => {
    const deps = await makeDeps(volunteer("vol-ana", "org-other"));

    expect(await respondToInvitation(deps, "id-1", "accept")).toEqual({ status: "forbidden" });
  });

  it("rejects bad input and signed-out users", async () => {
    const deps = await makeDeps(volunteer("vol-ana"));

    expect(await respondToInvitation(deps, "id-1", "maybe")).toEqual({ status: "not-found" });
    expect(await respondToInvitation(deps, 42, "accept")).toEqual({ status: "not-found" });
    expect(await respondToInvitation(await makeDeps(signedOut), "id-1", "accept")).toEqual({
      status: "forbidden",
    });
  });

  it("reports when the sign-up checks now block the shift", async () => {
    const deps = await makeDeps(volunteer("vol-ana"));
    await deps.shifts.signUp("packing", "vol-eli", NOW.toISOString());
    await deps.shifts.signUp("packing", "vol-ben", NOW.toISOString());

    expect(await respondToInvitation(deps, "id-1", "accept")).toEqual({
      status: "blocked",
      reason: "shift-full",
    });
  });
});
