import { describe, expect, it } from "vitest";
import type { Availability } from "@/lib/domain/availability";
import type { CurrentUser, Role } from "@/lib/domain/permissions";
import { createInMemoryAvailabilityRepository } from "@/lib/repositories/in-memory-availability-repository";
import {
  addAvailability,
  listMyAvailability,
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

  it.each([
    ["a signed-out visitor", null],
    ["an organizer who is not a volunteer", user("ORGANIZER")],
  ])("is forbidden for %s", async (_label, currentUser) => {
    expect(await listMyAvailability(setup(currentUser, [theirs]).deps)).toEqual({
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
    expect(await availability.listAll()).toEqual([]);
  });

  it.each([
    ["a signed-out visitor", null],
    ["an organizer who is not a volunteer", user("ORGANIZER")],
    ["an org admin who is not a volunteer", user("ORG_ADMIN")],
  ])("is forbidden for %s, before the input is checked", async (_label, currentUser) => {
    const { deps, availability } = setup(currentUser);

    expect(await addAvailability(deps, { start: "nope" })).toEqual({ status: "forbidden" });
    expect(await availability.listAll()).toEqual([]);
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
    expect(await availability.listAll()).toEqual([]);
  });

  it("reports another volunteer's window as not found and keeps it", async () => {
    const { deps, availability } = setup(user("VOLUNTEER"), [theirs]);

    expect(await removeAvailability(deps, "b1")).toEqual({ status: "not-found" });
    expect(await availability.listAll()).toEqual([theirs]);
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
    expect(await availability.listAll()).toHaveLength(1);
  });
});
