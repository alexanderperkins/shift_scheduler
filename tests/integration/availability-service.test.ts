import { describe, expect, it } from "vitest";
import type { Availability } from "@/lib/domain/availability";
import type { CurrentUser, Role } from "@/lib/domain/permissions";
import { createInMemoryAvailabilityRepository } from "@/lib/repositories/in-memory-availability-repository";
import {
  addAvailability,
  listMyAvailability,
  listOrgAvailability,
  removeAvailability,
  type AvailabilityDeps,
} from "@/lib/volunteer/availability-service";

const at = (hhmm: string) => `2026-12-20T${hhmm}:00.000Z`;

const mine = (id: string, start: string, end: string): Availability => ({
  id,
  volunteerId: "vol-a",
  start: at(start),
  end: at(end),
});
const theirs: Availability = {
  id: "b1",
  volunteerId: "vol-b",
  start: at("09:00"),
  end: at("17:00"),
};

function user(role: Role, id = "vol-a"): CurrentUser {
  return { id, name: "Test User", memberships: [{ orgId: "org-1", role }], orgId: "org-1", role };
}

/** A signed-in user who belongs to no org yet. */
const noOrgUser: CurrentUser = {
  id: "vol-a",
  name: "New User",
  memberships: [],
  orgId: null,
  role: null,
};

/** Every kind of signed-in user: availability is the person's own, whatever their orgs. */
const signedInUsers = [
  ["a volunteer", user("VOLUNTEER")],
  ["an organizer", user("ORGANIZER")],
  ["an org admin", user("ORG_ADMIN")],
  ["a user in no org", noOrgUser],
] as const;

function setup(currentUser: CurrentUser | null, seed: Availability[] = []) {
  let n = 0;
  const availability = createInMemoryAvailabilityRepository(seed, { newId: () => `new-${++n}` });
  const deps: AvailabilityDeps = { user: currentUser, availability };
  return { deps, availability };
}

const valid = { start: at("10:00"), end: at("12:00") };

describe("listMyAvailability", () => {
  it("returns only the signed-in volunteer's windows, with only id, start and end", async () => {
    const { deps } = setup(user("VOLUNTEER"), [
      mine("a2", "13:00", "14:00"),
      theirs,
      mine("a1", "08:00", "09:00"),
    ]);

    expect(await listMyAvailability(deps)).toEqual({
      status: "ok",
      windows: [
        { id: "a1", start: at("08:00"), end: at("09:00") },
        { id: "a2", start: at("13:00"), end: at("14:00") },
      ],
    });
  });

  it.each(signedInUsers)("lets %s read their own windows", async (_label, currentUser) => {
    const { deps } = setup(currentUser, [mine("a1", "08:00", "09:00"), theirs]);

    expect(await listMyAvailability(deps)).toEqual({
      status: "ok",
      windows: [{ id: "a1", start: at("08:00"), end: at("09:00") }],
    });
  });

  it("is forbidden for a signed-out visitor", async () => {
    expect(await listMyAvailability(setup(null, [theirs]).deps)).toEqual({
      status: "forbidden",
    });
  });
});

describe("addAvailability", () => {
  it("saves a window for the signed-in volunteer", async () => {
    const { deps, availability } = setup(user("VOLUNTEER"));

    expect(await addAvailability(deps, valid)).toEqual({
      status: "saved",
      id: "new-1",
      mergedCount: 0,
    });
    expect(await availability.listByVolunteer("vol-a")).toEqual([mine("new-1", "10:00", "12:00")]);
  });

  it("merges the new window with the volunteer's overlapping and touching windows", async () => {
    const { deps, availability } = setup(user("VOLUNTEER"), [
      mine("a1", "09:00", "10:30"),
      mine("a2", "12:00", "13:00"),
      mine("a3", "15:00", "16:00"),
    ]);

    expect(await addAvailability(deps, valid)).toEqual({
      status: "saved",
      id: "new-1",
      mergedCount: 2,
    });
    expect(await availability.listByVolunteer("vol-a")).toEqual([
      mine("new-1", "09:00", "13:00"),
      mine("a3", "15:00", "16:00"),
    ]);
  });

  it("never merges or changes another volunteer's windows", async () => {
    const { deps, availability } = setup(user("VOLUNTEER"), [theirs]);

    expect(await addAvailability(deps, valid)).toMatchObject({ status: "saved", mergedCount: 0 });
    expect(await availability.listByVolunteer("vol-b")).toEqual([theirs]);
  });

  it("returns field errors and writes nothing for invalid input", async () => {
    const { deps, availability } = setup(user("VOLUNTEER"));

    expect(await addAvailability(deps, { start: at("12:00"), end: at("10:00") })).toEqual({
      status: "invalid",
      errors: { end: "End must be after start." },
    });
    expect(await availability.listByVolunteers(["vol-a", "vol-b"])).toEqual([]);
  });

  it.each(signedInUsers)("lets %s save their own window", async (_label, currentUser) => {
    const { deps, availability } = setup(currentUser);

    expect(await addAvailability(deps, valid)).toMatchObject({ status: "saved" });
    expect(await availability.listByVolunteer("vol-a")).toHaveLength(1);
  });

  it("is forbidden for a signed-out visitor, before the input is checked", async () => {
    const { deps, availability } = setup(null);

    expect(await addAvailability(deps, { start: "nope" })).toEqual({ status: "forbidden" });
    expect(await availability.listByVolunteers(["vol-a", "vol-b"])).toEqual([]);
  });

  it("ignores a volunteer id smuggled into the input", async () => {
    const { deps, availability } = setup(user("VOLUNTEER"));

    await addAvailability(deps, { ...valid, volunteerId: "vol-b" } as never);

    expect(await availability.listByVolunteer("vol-b")).toEqual([]);
    expect(await availability.listByVolunteer("vol-a")).toHaveLength(1);
  });
});

describe("removeAvailability", () => {
  it("removes the volunteer's own window", async () => {
    const { deps, availability } = setup(user("VOLUNTEER"), [mine("a1", "09:00", "10:00")]);

    expect(await removeAvailability(deps, "a1")).toEqual({ status: "removed" });
    expect(await availability.listByVolunteers(["vol-a", "vol-b"])).toEqual([]);
  });

  it.each(signedInUsers)("lets %s remove their own window", async (_label, currentUser) => {
    const { deps, availability } = setup(currentUser, [mine("a1", "09:00", "10:00")]);

    expect(await removeAvailability(deps, "a1")).toEqual({ status: "removed" });
    expect(await availability.listByVolunteer("vol-a")).toEqual([]);
  });

  it("reports another volunteer's window as not found and keeps it", async () => {
    const { deps, availability } = setup(user("VOLUNTEER"), [theirs]);

    expect(await removeAvailability(deps, "b1")).toEqual({ status: "not-found" });
    expect(await availability.listByVolunteers(["vol-a", "vol-b"])).toEqual([theirs]);
  });

  it.each([undefined, 42, "missing"])(
    "reports a missing or malformed id (%j) as not found",
    async (id) => {
      expect(await removeAvailability(setup(user("VOLUNTEER")).deps, id)).toEqual({
        status: "not-found",
      });
    },
  );

  it("is forbidden for a signed-out visitor", async () => {
    const { deps, availability } = setup(null, [mine("a1", "09:00", "10:00")]);

    expect(await removeAvailability(deps, "a1")).toEqual({ status: "forbidden" });
    expect(await availability.listByVolunteers(["vol-a", "vol-b"])).toHaveLength(1);
  });
});

describe("listOrgAvailability", () => {
  const otherOrgWindow: Availability = {
    id: "x1",
    volunteerId: "vol-x",
    start: at("09:00"),
    end: at("17:00"),
  };
  // vol-a and vol-b volunteer for org-1; vol-x only for org-2.
  const volunteersByOrg: Record<string, string[]> = {
    "org-1": ["vol-a", "vol-b"],
    "org-2": ["vol-x"],
  };
  const users = {
    async listVolunteerIds(orgId: string) {
      return volunteersByOrg[orgId] ?? [];
    },
  };

  function orgSetup(currentUser: CurrentUser | null) {
    const { deps } = setup(currentUser, [mine("a1", "08:00", "09:00"), theirs, otherOrgWindow]);
    return { ...deps, users };
  }

  it.each(["ORGANIZER", "ORG_ADMIN"] as const)(
    "gives an %s of the org only the windows of that org's volunteers",
    async (role) => {
      const deps = orgSetup(user(role, "org-person"));

      expect(await listOrgAvailability(deps, "org-1")).toEqual({
        status: "ok",
        windows: [mine("a1", "08:00", "09:00"), theirs],
      });
    },
  );

  it("never returns windows of a volunteer who is only in another org", async () => {
    const deps = orgSetup(user("ORGANIZER", "org-person"));

    const result = await listOrgAvailability(deps, "org-1");

    expect(result.status === "ok" && result.windows.map((w) => w.volunteerId)).not.toContain(
      "vol-x",
    );
  });

  it.each([
    ["a signed-out visitor", null, "org-1"],
    ["a volunteer of the org", user("VOLUNTEER"), "org-1"],
    ["an organizer of a different org", user("ORGANIZER", "org-person"), "org-2"],
  ])("is forbidden for %s", async (_label, currentUser, orgId) => {
    expect(await listOrgAvailability(orgSetup(currentUser), orgId)).toEqual({
      status: "forbidden",
    });
  });
});
