import { describe, expect, it } from "vitest";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import { seedEvents } from "@/lib/repositories/seed-events";
import { seedShifts } from "@/lib/repositories/seed-shifts";
import { listMyOccupiedShifts } from "@/lib/volunteer/occupied-service";
import { volunteer } from "../helpers/users";

function deps(userId: string) {
  return {
    user: volunteer(userId),
    events: createInMemoryEventRepository(seedEvents),
    shifts: createInMemoryShiftRepository(seedShifts),
  };
}

describe("listMyOccupiedShifts", () => {
  it("loads only the signed-in volunteer's own shifts, with event names", async () => {
    const result = await listMyOccupiedShifts(deps("vol-ana"));

    expect(result.map((s) => [s.id, s.eventName])).toEqual([
      ["shift-setup", "Spring Fair"],
      ["shift-tickets", "Spring Fair"],
    ]);
  });

  it("leaves out a cancelled shift the volunteer was on", async () => {
    const result = await listMyOccupiedShifts(deps("vol-eli"));

    expect(result.map((s) => s.id)).toEqual(["shift-sorting"]);
  });
});
