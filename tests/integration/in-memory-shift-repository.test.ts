import { describe, expect, it } from "vitest";
import type { Shift } from "@/lib/domain/shift";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";

function makeShift(id: string, start: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "e1",
    start,
    end: "2026-12-31T23:00:00.000Z",
    minStaff: 1,
    maxStaff: 2,
    cancelled: false,
    assignedVolunteerIds: ["v1"],
    ...overrides,
  };
}

describe("in-memory ShiftRepository.listAll", () => {
  it("returns an empty list when seeded with no shifts", async () => {
    const repo = createInMemoryShiftRepository([]);
    expect(await repo.listAll()).toEqual([]);
  });

  it("returns shifts ordered by start time, then by id", async () => {
    const repo = createInMemoryShiftRepository([
      makeShift("c", "2026-12-02T09:00:00.000Z"),
      makeShift("b", "2026-12-01T09:00:00.000Z"),
      makeShift("a", "2026-12-01T09:00:00.000Z"),
    ]);

    const ids = (await repo.listAll()).map((s) => s.id);

    expect(ids).toEqual(["a", "b", "c"]);
  });

  it("includes cancelled shifts", async () => {
    const repo = createInMemoryShiftRepository([
      makeShift("s1", "2026-12-01T09:00:00.000Z", { cancelled: true }),
    ]);

    const shifts = await repo.listAll();

    expect(shifts).toHaveLength(1);
    expect(shifts[0].cancelled).toBe(true);
  });

  it("does not let callers alter stored shifts by mutating the result", async () => {
    const repo = createInMemoryShiftRepository([makeShift("s1", "2026-12-01T09:00:00.000Z")]);

    const first = await repo.listAll();
    first.pop();
    const again = await repo.listAll();
    (again[0].assignedVolunteerIds as string[]).push("intruder");
    (again[0] as { minStaff: number }).minStaff = 99;

    const fresh = await repo.listAll();
    expect(fresh).toHaveLength(1);
    expect(fresh[0].assignedVolunteerIds).toEqual(["v1"]);
    expect(fresh[0].minStaff).toBe(1);
  });

  it("is not affected by later mutation of the seed array", async () => {
    const seed = [makeShift("s1", "2026-12-01T09:00:00.000Z")];
    const repo = createInMemoryShiftRepository(seed);

    seed.push(makeShift("s2", "2026-12-02T09:00:00.000Z"));

    expect((await repo.listAll()).map((s) => s.id)).toEqual(["s1"]);
  });
});

describe("in-memory ShiftRepository.listByVolunteer", () => {
  const repo = createInMemoryShiftRepository([
    makeShift("later", "2026-12-02T09:00:00.000Z", { assignedVolunteerIds: ["v1", "v2"] }),
    makeShift("theirs", "2026-12-01T10:00:00.000Z", { assignedVolunteerIds: ["v2"] }),
    makeShift("b", "2026-12-01T09:00:00.000Z", { assignedVolunteerIds: ["v1"] }),
    makeShift("a", "2026-12-01T09:00:00.000Z", { assignedVolunteerIds: ["v1"], cancelled: true }),
  ]);

  it("returns only the volunteer's shifts, cancelled ones included, ordered by start then id", async () => {
    const ids = (await repo.listByVolunteer("v1")).map((s) => s.id);

    expect(ids).toEqual(["a", "b", "later"]);
  });

  it("never returns a shift the volunteer isn't on", async () => {
    const shifts = await repo.listByVolunteer("v1");

    expect(shifts.every((s) => s.assignedVolunteerIds.includes("v1"))).toBe(true);
    expect(shifts.map((s) => s.id)).not.toContain("theirs");
  });

  it("returns nothing for a volunteer with no assignments", async () => {
    expect(await repo.listByVolunteer("nobody")).toEqual([]);
  });

  it("does not let callers alter stored shifts by mutating the result", async () => {
    const [first] = await repo.listByVolunteer("v1");
    (first.assignedVolunteerIds as string[]).push("intruder");

    const [again] = await repo.listByVolunteer("v1");
    expect(again.assignedVolunteerIds).toEqual(["v1"]);
  });
});

describe("in-memory ShiftRepository writes", () => {
  const input = {
    start: "2026-12-19T14:00:00.000Z",
    end: "2026-12-19T17:00:00.000Z",
    minStaff: 2,
    maxStaff: 4,
  };

  function repoWith(seed: Shift[] = []) {
    let n = 0;
    return createInMemoryShiftRepository(seed, { newId: () => `new-${++n}` });
  }

  it("lists one event's shifts ordered by start, then id", async () => {
    const repo = repoWith([
      makeShift("b", "2026-12-01T09:00:00.000Z"),
      makeShift("other", "2026-12-01T08:00:00.000Z", { eventId: "e2" }),
      makeShift("a", "2026-12-01T09:00:00.000Z"),
    ]);

    expect((await repo.listByEvent("e1")).map((s) => s.id)).toEqual(["a", "b"]);
  });

  it("gets a shift by id, or null when there is none", async () => {
    const repo = repoWith([makeShift("s1", "2026-12-01T09:00:00.000Z")]);

    expect((await repo.get("s1"))?.id).toBe("s1");
    expect(await repo.get("missing")).toBeNull();
  });

  it("creates an uncancelled shift with no volunteers and a new id", async () => {
    const repo = repoWith();

    const created = await repo.create("e1", input);

    expect(created).toEqual({
      id: "new-1",
      eventId: "e1",
      ...input,
      cancelled: false,
      assignedVolunteerIds: [],
    });
    expect(await repo.listByEvent("e1")).toEqual([created]);
  });

  it("updates times and staffing but keeps volunteers and the cancelled flag", async () => {
    const repo = repoWith([
      makeShift("s1", "2026-12-01T09:00:00.000Z", { assignedVolunteerIds: ["v1", "v2"] }),
    ]);

    const updated = await repo.update("s1", input);

    expect(updated).toEqual({
      id: "s1",
      eventId: "e1",
      ...input,
      cancelled: false,
      assignedVolunteerIds: ["v1", "v2"],
    });
    expect(await repo.get("s1")).toEqual(updated);
  });

  it("cancels a shift by setting cancelled = true and keeps it on record", async () => {
    const repo = repoWith([makeShift("s1", "2026-12-01T09:00:00.000Z")]);

    await repo.setCancelled("s1", true);

    const all = await repo.listAll();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: "s1", cancelled: true, assignedVolunteerIds: ["v1"] });
  });

  it("restores a cancelled shift", async () => {
    const repo = repoWith([makeShift("s1", "2026-12-01T09:00:00.000Z", { cancelled: true })]);

    expect((await repo.setCancelled("s1", false)).cancelled).toBe(false);
  });

  it("rejects writes to a shift that does not exist", async () => {
    const repo = repoWith();

    await expect(repo.update("missing", input)).rejects.toThrow("Shift missing not found");
    await expect(repo.setCancelled("missing", true)).rejects.toThrow("Shift missing not found");
  });
});

describe("in-memory ShiftRepository signUp and withdraw", () => {
  const NOW = "2026-12-01T00:00:00.000Z";
  const DAY = "2026-12-05";

  /** A shift on one fixed UTC day, from "HH:MM" times, with no volunteers unless given. */
  function shiftAt(id: string, start: string, end: string, overrides: Partial<Shift> = {}): Shift {
    return makeShift(id, `${DAY}T${start}:00.000Z`, {
      end: `${DAY}T${end}:00.000Z`,
      assignedVolunteerIds: [],
      ...overrides,
    });
  }

  it("signs a volunteer up and stores the assignment", async () => {
    const repo = createInMemoryShiftRepository([shiftAt("s1", "13:00", "15:00")]);

    expect(await repo.signUp("s1", "vol-a", NOW)).toEqual({ allowed: true });
    expect((await repo.get("s1"))?.assignedVolunteerIds).toEqual(["vol-a"]);
  });

  it("allows a back-to-back shift", async () => {
    const repo = createInMemoryShiftRepository([
      shiftAt("mine", "13:00", "15:00", { assignedVolunteerIds: ["vol-a"] }),
      shiftAt("next", "15:00", "17:00"),
    ]);

    expect(await repo.signUp("next", "vol-a", NOW)).toEqual({ allowed: true });
  });

  it.each([
    [
      "an overlapping shift",
      "new",
      NOW,
      { allowed: false, reason: "overlap", conflictingShiftIds: ["mine"] },
    ],
    ["a full shift", "full", NOW, { allowed: false, reason: "shift-full" }],
    ["a cancelled shift", "cancelled", NOW, { allowed: false, reason: "shift-cancelled" }],
    ["a shift they are already on", "mine", NOW, { allowed: false, reason: "already-assigned" }],
    ["an unknown shift", "missing", NOW, { allowed: false, reason: "unknown-shift" }],
    [
      "a shift that has started",
      "new",
      `${DAY}T14:00:00.000Z`,
      { allowed: false, reason: "shift-started" },
    ],
  ])("blocks %s and changes nothing", async (_label, shiftId, now, expected) => {
    const repo = createInMemoryShiftRepository([
      shiftAt("mine", "13:00", "15:00", { assignedVolunteerIds: ["vol-a"] }),
      shiftAt("new", "14:00", "16:00"),
      shiftAt("full", "18:00", "19:00", { maxStaff: 1, assignedVolunteerIds: ["vol-b"] }),
      shiftAt("cancelled", "20:00", "21:00", { cancelled: true }),
    ]);
    const before = await repo.listAll();

    expect(await repo.signUp(shiftId, "vol-a", now)).toEqual(expected);
    expect(await repo.listAll()).toEqual(before);
  });

  it("lets only one of two simultaneous signups take the last spot", async () => {
    const repo = createInMemoryShiftRepository([
      shiftAt("s1", "13:00", "15:00", { maxStaff: 2, assignedVolunteerIds: ["vol-x"] }),
    ]);

    const results = await Promise.all([
      repo.signUp("s1", "vol-a", NOW),
      repo.signUp("s1", "vol-b", NOW),
    ]);

    expect(results.filter((r) => r.allowed)).toHaveLength(1);
    expect(results.filter((r) => !r.allowed)).toEqual([{ allowed: false, reason: "shift-full" }]);
    expect((await repo.get("s1"))?.assignedVolunteerIds).toHaveLength(2);
  });

  it("lets a volunteer win only one of two overlapping shifts signed up for at once", async () => {
    const repo = createInMemoryShiftRepository([
      shiftAt("s1", "13:00", "15:00"),
      shiftAt("s2", "14:00", "16:00"),
    ]);

    const results = await Promise.all([
      repo.signUp("s1", "vol-a", NOW),
      repo.signUp("s2", "vol-a", NOW),
    ]);

    expect(results.filter((r) => r.allowed)).toHaveLength(1);
    const assigned = (await repo.listAll()).filter((s) => s.assignedVolunteerIds.includes("vol-a"));
    expect(assigned).toHaveLength(1);
  });

  it("withdraws a volunteer before the shift starts and keeps the others", async () => {
    const repo = createInMemoryShiftRepository([
      shiftAt("s1", "13:00", "15:00", { assignedVolunteerIds: ["vol-a", "vol-b"] }),
    ]);

    expect(await repo.withdraw("s1", "vol-a", NOW)).toEqual({ allowed: true });
    expect((await repo.get("s1"))?.assignedVolunteerIds).toEqual(["vol-b"]);
  });

  it.each([
    ["once the shift has started", "s1", "vol-a", `${DAY}T13:00:00.000Z`, "shift-started"],
    ["when the volunteer is not on the shift", "s1", "vol-z", NOW, "not-assigned"],
    ["for an unknown shift", "missing", "vol-a", NOW, "unknown-shift"],
  ])(
    "blocks withdrawing %s and changes nothing",
    async (_label, shiftId, volunteerId, now, reason) => {
      const repo = createInMemoryShiftRepository([
        shiftAt("s1", "13:00", "15:00", { assignedVolunteerIds: ["vol-a"] }),
      ]);

      expect(await repo.withdraw(shiftId, volunteerId, now)).toEqual({ allowed: false, reason });
      expect((await repo.get("s1"))?.assignedVolunteerIds).toEqual(["vol-a"]);
    },
  );
});
