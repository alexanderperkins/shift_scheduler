import { describe, expect, it } from "vitest";
import type { OrgEvent } from "@/lib/domain/event";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import {
  signUpForShift,
  withdrawFromShift,
  type VolunteerDeps,
} from "@/lib/volunteer/signup-service";
import { orgAdmin, organizer, signedOut, volunteer } from "../helpers/users";

const DAY = "2026-12-05";
const BEFORE = new Date("2026-12-01T00:00:00.000Z");
const ME = "vol-a";

const events: OrgEvent[] = [
  { id: "fair", orgId: "org-1", name: "Fair", category: "COMMUNITY", address: null },
  { id: "elsewhere", orgId: "org-2", name: "Elsewhere", category: "OTHER", address: null },
];

function shiftAt(id: string, start: string, end: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "fair",
    start: `${DAY}T${start}:00.000Z`,
    end: `${DAY}T${end}:00.000Z`,
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: [],
    ...overrides,
  };
}

const seed: Shift[] = [
  shiftAt("mine", "09:00", "11:00", { assignedVolunteerIds: [ME] }),
  shiftAt("open", "13:00", "15:00"),
  shiftAt("overlap", "10:00", "12:00"),
  shiftAt("back-to-back", "11:00", "12:00"),
  shiftAt("full", "16:00", "17:00", { maxStaff: 1, assignedVolunteerIds: ["vol-b"] }),
  shiftAt("cancelled", "18:00", "19:00", { cancelled: true }),
  shiftAt("other-org", "13:00", "15:00", { eventId: "elsewhere" }),
];

function setup(user: CurrentUser | null = volunteer(ME, "org-1"), now = BEFORE) {
  const deps: VolunteerDeps = {
    user,
    events: createInMemoryEventRepository(events),
    shifts: createInMemoryShiftRepository(seed),
    now: () => now,
  };
  const assigned = async (id: string) => (await deps.shifts.get(id))?.assignedVolunteerIds;
  return { deps, assigned };
}

describe("signUpForShift", () => {
  it("signs a volunteer of the shift's org up for an open shift", async () => {
    const { deps, assigned } = setup();

    expect(await signUpForShift(deps, "open")).toEqual({ status: "signed-up", shiftId: "open" });
    expect(await assigned("open")).toEqual([ME]);
  });

  it("allows a back-to-back shift", async () => {
    const { deps } = setup();

    expect((await signUpForShift(deps, "back-to-back")).status).toBe("signed-up");
  });

  it.each([
    [
      "an overlapping shift",
      "overlap",
      { status: "blocked", reason: "overlap", conflictingShiftIds: ["mine"] },
    ],
    ["a full shift", "full", { status: "blocked", reason: "shift-full" }],
    ["a cancelled shift", "cancelled", { status: "blocked", reason: "shift-cancelled" }],
    ["a shift they are already on", "mine", { status: "blocked", reason: "already-assigned" }],
  ])("blocks %s and writes nothing", async (_label, shiftId, expected) => {
    const { deps } = setup();
    const before = await deps.shifts.listAll();

    expect(await signUpForShift(deps, shiftId)).toEqual(expected);
    expect(await deps.shifts.listAll()).toEqual(before);
  });

  it("blocks a shift that has started, using the injected clock", async () => {
    const { deps, assigned } = setup(volunteer(ME, "org-1"), new Date(`${DAY}T13:00:00.000Z`));

    expect(await signUpForShift(deps, "open")).toEqual({
      status: "blocked",
      reason: "shift-started",
    });
    expect(await assigned("open")).toEqual([]);
  });

  it.each([
    ["a signed-out visitor", signedOut],
    ["an organizer of the org", organizer("org-person", "org-1")],
    ["an org admin of the org", orgAdmin("org-person", "org-1")],
    ["a volunteer of another org", volunteer(ME, "org-2")],
  ])("forbids %s and writes nothing", async (_label, user) => {
    const { deps, assigned } = setup(user);

    expect(await signUpForShift(deps, "open")).toEqual({ status: "forbidden" });
    expect(await assigned("open")).toEqual([]);
  });

  it("forbids a volunteer signing up for a shift in another org's event", async () => {
    const { deps, assigned } = setup();

    expect(await signUpForShift(deps, "other-org")).toEqual({ status: "forbidden" });
    expect(await assigned("other-org")).toEqual([]);
  });

  it.each([
    ["an unknown shift id", "missing"],
    ["an empty shift id", ""],
    ["a non-string shift id", 42],
    ["a missing shift id", null],
  ])("reports not-found for %s", async (_label, shiftId) => {
    const { deps } = setup();

    expect(await signUpForShift(deps, shiftId)).toEqual({ status: "not-found" });
  });

  it("always signs up the current user, never anyone else", async () => {
    const { deps, assigned } = setup(volunteer("vol-z", "org-1"));

    await signUpForShift(deps, "open");

    expect(await assigned("open")).toEqual(["vol-z"]);
  });
});

describe("withdrawFromShift", () => {
  it("withdraws the current volunteer before the shift starts", async () => {
    const { deps, assigned } = setup();

    expect(await withdrawFromShift(deps, "mine")).toEqual({ status: "withdrawn", shiftId: "mine" });
    expect(await assigned("mine")).toEqual([]);
  });

  it("blocks withdrawing once the shift has started, using the injected clock", async () => {
    const { deps, assigned } = setup(volunteer(ME, "org-1"), new Date(`${DAY}T09:00:00.000Z`));

    expect(await withdrawFromShift(deps, "mine")).toEqual({
      status: "blocked",
      reason: "shift-started",
    });
    expect(await assigned("mine")).toEqual([ME]);
  });

  it("blocks withdrawing from a shift they are not on", async () => {
    const { deps } = setup();

    expect(await withdrawFromShift(deps, "open")).toEqual({
      status: "blocked",
      reason: "not-assigned",
    });
  });

  it.each([
    ["a signed-out visitor", signedOut],
    ["an organizer of the org", organizer(ME, "org-1")],
    ["a volunteer of another org", volunteer(ME, "org-2")],
  ])("forbids %s and changes nothing", async (_label, user) => {
    const { deps, assigned } = setup(user);

    expect(await withdrawFromShift(deps, "mine")).toEqual({ status: "forbidden" });
    expect(await assigned("mine")).toEqual([ME]);
  });

  it.each([["missing"], [""], [undefined]])(
    "reports not-found for shift id %j",
    async (shiftId) => {
      const { deps } = setup();

      expect(await withdrawFromShift(deps, shiftId)).toEqual({ status: "not-found" });
    },
  );
});
