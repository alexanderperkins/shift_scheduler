import { describe, expect, it } from "vitest";
import type { OrgEvent } from "@/lib/domain/event";
import type { CurrentUser, Role } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import {
  createEvent,
  createShift,
  setShiftCancelled,
  updateEvent,
  updateShift,
  type OrganizerDeps,
} from "@/lib/organizer/organizer-service";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";

const ORG = "org-1";
const OTHER_ORG = "org-2";

const ownEvent: OrgEvent = {
  id: "e1",
  orgId: ORG,
  name: "Food Drive",
  category: "COMMUNITY",
  address: null,
};
const otherOrgEvent: OrgEvent = { ...ownEvent, id: "e2", orgId: OTHER_ORG, name: "Their Gala" };

const ownShift: Shift = {
  id: "s1",
  eventId: "e1",
  start: "2026-12-19T14:00:00.000Z",
  end: "2026-12-19T17:00:00.000Z",
  minStaff: 2,
  maxStaff: 4,
  cancelled: false,
  assignedVolunteerIds: ["v1"],
};
const otherOrgShift: Shift = { ...ownShift, id: "s2", eventId: "e2" };

const validShift = {
  start: "2026-12-20T09:00:00.000Z",
  end: "2026-12-20T12:00:00.000Z",
  minStaff: "1",
  maxStaff: "3",
};
const validEvent = { name: "Park Cleanup", category: "ENVIRONMENT", address: "" };

function userWithRole(role: Role, orgId = ORG): CurrentUser {
  return { id: "u1", name: "Test User", memberships: [{ orgId, role }], orgId, role };
}

function setup(user: CurrentUser | null = userWithRole("ORGANIZER")): OrganizerDeps {
  let n = 0;
  const newId = () => `new-${++n}`;
  return {
    user,
    events: createInMemoryEventRepository([ownEvent, otherOrgEvent], { newId }),
    shifts: createInMemoryShiftRepository([ownShift, otherOrgShift], { newId }),
  };
}

describe("events that carry a status (every Prisma event, and published seed events)", () => {
  // Regression: a stored event's own `status` (DRAFT or PUBLISHED) was mistaken for a denial.
  function setupWithStatus(status: "DRAFT" | "PUBLISHED"): OrganizerDeps {
    let n = 0;
    const newId = () => `new-${++n}`;
    return {
      user: userWithRole("ORGANIZER"),
      events: createInMemoryEventRepository([{ ...ownEvent, status }], { newId }),
      shifts: createInMemoryShiftRepository([ownShift], { newId }),
    };
  }

  it.each(["DRAFT", "PUBLISHED"] as const)(
    "lets the organizer edit a %s event and its shifts",
    async (status) => {
      const deps = setupWithStatus(status);

      expect(await updateEvent(deps, "e1", validEvent)).toEqual({ status: "saved", id: "e1" });
      expect(await createShift(deps, "e1", validShift)).toEqual({ status: "saved", id: "new-1" });
      expect(await updateShift(deps, "s1", validShift)).toEqual({ status: "saved", id: "s1" });
      expect(await setShiftCancelled(deps, "s1", true)).toEqual({ status: "saved", id: "s1" });
    },
  );
});

describe("createEvent", () => {
  it("creates an event in the organizer's org", async () => {
    const deps = setup();

    const result = await createEvent(deps, ORG, validEvent);

    expect(result).toEqual({ status: "saved", id: "new-1" });
    expect(await deps.events.get("new-1")).toEqual({
      id: "new-1",
      orgId: ORG,
      name: "Park Cleanup",
      category: "ENVIRONMENT",
      address: null,
      description: null,
      link: null,
    });
  });

  it("lets an org admin create an event", async () => {
    expect((await createEvent(setup(userWithRole("ORG_ADMIN")), ORG, validEvent)).status).toBe(
      "saved",
    );
  });

  it("returns field errors and saves nothing when the input is invalid", async () => {
    const deps = setup();

    const result = await createEvent(deps, ORG, { name: "", category: "PARTY" });

    expect(result).toEqual({
      status: "invalid",
      errors: { name: "Event name is required.", category: "Choose a category." },
    });
    expect(await deps.events.listByOrg(ORG)).toEqual([ownEvent]);
  });

  it.each([
    ["a volunteer", userWithRole("VOLUNTEER")],
    ["an organizer of another org", userWithRole("ORGANIZER", OTHER_ORG)],
    ["a signed-out visitor", null],
  ])("forbids %s and saves nothing", async (_, user) => {
    const deps = setup(user);

    expect(await createEvent(deps, ORG, validEvent)).toEqual({ status: "forbidden" });
    expect(await deps.events.listByOrg(ORG)).toEqual([ownEvent]);
  });

  it("checks the role before validating, so a volunteer learns nothing from field errors", async () => {
    expect(await createEvent(setup(userWithRole("VOLUNTEER")), ORG, {})).toEqual({
      status: "forbidden",
    });
  });

  it("forbids an org id that is not a string", async () => {
    expect(await createEvent(setup(), 42, validEvent)).toEqual({ status: "forbidden" });
  });
});

describe("updateEvent", () => {
  it("updates an event in the organizer's org", async () => {
    const deps = setup();

    const result = await updateEvent(deps, "e1", {
      name: "Winter Food Drive",
      category: "HEALTH",
      address: "1 Main St",
    });

    expect(result).toEqual({ status: "saved", id: "e1" });
    expect(await deps.events.get("e1")).toEqual({
      ...ownEvent,
      name: "Winter Food Drive",
      category: "HEALTH",
      address: "1 Main St",
      description: null,
      link: null,
    });
  });

  it("returns field errors and saves nothing when the input is invalid", async () => {
    const deps = setup();

    const result = await updateEvent(deps, "e1", { name: " ", category: "HEALTH" });

    expect(result).toEqual({ status: "invalid", errors: { name: "Event name is required." } });
    expect(await deps.events.get("e1")).toEqual(ownEvent);
  });

  it("forbids editing another org's event, using the org stored on the event", async () => {
    const deps = setup();

    expect(await updateEvent(deps, "e2", validEvent)).toEqual({ status: "forbidden" });
    expect(await deps.events.get("e2")).toEqual(otherOrgEvent);
  });

  it("reports an unknown event as not found", async () => {
    expect(await updateEvent(setup(), "missing", validEvent)).toEqual({ status: "not-found" });
  });
});

describe("createShift", () => {
  it("adds a shift to an event in the organizer's org", async () => {
    const deps = setup();

    const result = await createShift(deps, "e1", validShift);

    expect(result).toEqual({ status: "saved", id: "new-1" });
    expect(await deps.shifts.get("new-1")).toEqual({
      id: "new-1",
      eventId: "e1",
      start: validShift.start,
      end: validShift.end,
      minStaff: 1,
      maxStaff: 3,
      cancelled: false,
      assignedVolunteerIds: [],
    });
  });

  it("returns field errors and saves nothing when the input is invalid", async () => {
    const deps = setup();

    const result = await createShift(deps, "e1", {
      ...validShift,
      end: validShift.start,
      minStaff: "5",
    });

    expect(result).toEqual({
      status: "invalid",
      errors: {
        end: "End can't equal start.",
        maxStaff: "Max staff must be at least min staff (5).",
      },
    });
    expect(await deps.shifts.listByEvent("e1")).toEqual([ownShift]);
  });

  it("forbids a volunteer and saves nothing", async () => {
    const deps = setup(userWithRole("VOLUNTEER"));

    expect(await createShift(deps, "e1", validShift)).toEqual({ status: "forbidden" });
    expect(await deps.shifts.listByEvent("e1")).toEqual([ownShift]);
  });

  it("forbids adding a shift to another org's event", async () => {
    const deps = setup();

    expect(await createShift(deps, "e2", validShift)).toEqual({ status: "forbidden" });
    expect(await deps.shifts.listByEvent("e2")).toEqual([otherOrgShift]);
  });

  it("reports an unknown event as not found", async () => {
    expect(await createShift(setup(), "missing", validShift)).toEqual({ status: "not-found" });
  });
});

describe("updateShift", () => {
  it("updates times and staffing and keeps assigned volunteers", async () => {
    const deps = setup();

    const result = await updateShift(deps, "s1", validShift);

    expect(result).toEqual({ status: "saved", id: "s1" });
    expect(await deps.shifts.get("s1")).toEqual({
      ...ownShift,
      start: validShift.start,
      end: validShift.end,
      minStaff: 1,
      maxStaff: 3,
    });
  });

  it("returns field errors and saves nothing when the input is invalid", async () => {
    const deps = setup();

    const result = await updateShift(deps, "s1", { ...validShift, minStaff: "-1" });

    expect(result).toEqual({
      status: "invalid",
      errors: { minStaff: "Min staff can't be negative." },
    });
    expect(await deps.shifts.get("s1")).toEqual(ownShift);
  });

  it("forbids editing another org's shift", async () => {
    const deps = setup();

    expect(await updateShift(deps, "s2", validShift)).toEqual({ status: "forbidden" });
    expect(await deps.shifts.get("s2")).toEqual(otherOrgShift);
  });

  it("reports an unknown shift as not found", async () => {
    expect(await updateShift(setup(), "missing", validShift)).toEqual({ status: "not-found" });
  });
});

describe("setShiftCancelled", () => {
  it("cancels a shift by setting cancelled = true instead of deleting it", async () => {
    const deps = setup();

    const result = await setShiftCancelled(deps, "s1", true);

    expect(result).toEqual({ status: "saved", id: "s1" });
    expect(await deps.shifts.listByEvent("e1")).toEqual([{ ...ownShift, cancelled: true }]);
  });

  it("restores a cancelled shift", async () => {
    const deps = setup();
    await setShiftCancelled(deps, "s1", true);

    await setShiftCancelled(deps, "s1", false);

    expect(await deps.shifts.get("s1")).toEqual(ownShift);
  });

  it("forbids a volunteer from cancelling a shift", async () => {
    const deps = setup(userWithRole("VOLUNTEER"));

    expect(await setShiftCancelled(deps, "s1", true)).toEqual({ status: "forbidden" });
    expect((await deps.shifts.get("s1"))?.cancelled).toBe(false);
  });

  it("forbids cancelling another org's shift", async () => {
    const deps = setup();

    expect(await setShiftCancelled(deps, "s2", true)).toEqual({ status: "forbidden" });
    expect((await deps.shifts.get("s2"))?.cancelled).toBe(false);
  });

  it("reports an unknown shift as not found", async () => {
    expect(await setShiftCancelled(setup(), "missing", true)).toEqual({ status: "not-found" });
  });
});
