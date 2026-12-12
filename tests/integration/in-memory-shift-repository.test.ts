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
