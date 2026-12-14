import { describe, expect, it } from "vitest";
import type { Availability } from "@/lib/domain/availability";
import { createInMemoryAvailabilityRepository } from "@/lib/repositories/in-memory-availability-repository";

const at = (hhmm: string) => `2026-12-05T${hhmm}:00.000Z`;

function stored(id: string, volunteerId: string, start: string, end: string): Availability {
  return { id, volunteerId, start: at(start), end: at(end) };
}

function repoWith(seed: Availability[] = []) {
  let n = 0;
  return createInMemoryAvailabilityRepository(seed, { newId: () => `new-${++n}` });
}

describe("in-memory AvailabilityRepository", () => {
  it("lists one volunteer's windows ordered by start, then id", async () => {
    const repo = repoWith([
      stored("a3", "vol-a", "13:00", "14:00"),
      stored("b1", "vol-b", "09:00", "10:00"),
      stored("a2", "vol-a", "09:00", "10:00"),
      stored("a1", "vol-a", "09:00", "11:00"),
    ]);

    expect((await repo.listByVolunteer("vol-a")).map((a) => a.id)).toEqual(["a1", "a2", "a3"]);
    expect(await repo.listByVolunteer("nobody")).toEqual([]);
  });

  it("lists only the given volunteers' windows, ordered by volunteer, then start", async () => {
    const repo = repoWith([
      stored("b1", "vol-b", "09:00", "10:00"),
      stored("c1", "vol-c", "08:00", "09:00"),
      stored("a2", "vol-a", "13:00", "14:00"),
      stored("a1", "vol-a", "09:00", "10:00"),
    ]);

    expect((await repo.listByVolunteers(["vol-b", "vol-a"])).map((a) => a.id)).toEqual([
      "a1",
      "a2",
      "b1",
    ]);
    expect(await repo.listByVolunteers([])).toEqual([]);
  });

  it("adds a window with a new id", async () => {
    const repo = repoWith();

    const added = await repo.add(
      { volunteerId: "vol-a", start: at("09:00"), end: at("10:00") },
      [],
    );

    expect(added).toEqual(stored("new-1", "vol-a", "09:00", "10:00"));
    expect(await repo.listByVolunteer("vol-a")).toEqual([added]);
  });

  it("deletes the absorbed windows when adding the merged one", async () => {
    const repo = repoWith([
      stored("a1", "vol-a", "09:00", "10:00"),
      stored("a2", "vol-a", "10:00", "11:00"),
      stored("a3", "vol-a", "15:00", "16:00"),
    ]);

    await repo.add({ volunteerId: "vol-a", start: at("09:00"), end: at("12:00") }, ["a1", "a2"]);

    expect(await repo.listByVolunteer("vol-a")).toEqual([
      stored("new-1", "vol-a", "09:00", "12:00"),
      stored("a3", "vol-a", "15:00", "16:00"),
    ]);
  });

  it("never deletes another volunteer's window, even if its id is passed as absorbed", async () => {
    const repo = repoWith([stored("b1", "vol-b", "09:00", "10:00")]);

    await repo.add({ volunteerId: "vol-a", start: at("09:00"), end: at("10:00") }, ["b1"]);

    expect(await repo.listByVolunteer("vol-b")).toEqual([stored("b1", "vol-b", "09:00", "10:00")]);
  });

  it("removes a volunteer's own window", async () => {
    const repo = repoWith([stored("a1", "vol-a", "09:00", "10:00")]);

    expect(await repo.remove("vol-a", "a1")).toBe(true);
    expect(await repo.listByVolunteer("vol-a")).toEqual([]);
  });

  it("refuses to remove another volunteer's window or a missing one", async () => {
    const repo = repoWith([stored("b1", "vol-b", "09:00", "10:00")]);

    expect(await repo.remove("vol-a", "b1")).toBe(false);
    expect(await repo.remove("vol-a", "missing")).toBe(false);
    expect(await repo.listByVolunteers(["vol-a", "vol-b"])).toHaveLength(1);
  });

  it("returns copies, so callers can't change stored windows", async () => {
    const seed = [stored("a1", "vol-a", "09:00", "10:00")];
    const repo = repoWith(seed);

    const [listed] = await repo.listByVolunteer("vol-a");
    (listed as { start: string }).start = at("00:00");
    (seed[0] as { start: string }).start = at("00:00");

    expect(await repo.listByVolunteer("vol-a")).toEqual([stored("a1", "vol-a", "09:00", "10:00")]);
  });
});
