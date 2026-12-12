import { describe, expect, it } from "vitest";
import {
  createPrismaShiftRepository,
  type ShiftRow,
  type ShiftRowSource,
} from "@/lib/repositories/prisma-shift-repository";

function makeRow(id: string, overrides: Partial<ShiftRow> = {}): ShiftRow {
  return {
    id,
    eventId: "e1",
    start: new Date("2026-12-01T09:00:00.000Z"),
    end: new Date("2026-12-01T12:00:00.000Z"),
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignments: [],
    ...overrides,
  };
}

function fakeSource(rows: ShiftRow[]): ShiftRowSource & { calls: unknown[] } {
  const calls: unknown[] = [];
  return {
    calls,
    shift: {
      async findMany(args) {
        calls.push(args);
        return rows;
      },
    },
  };
}

describe("Prisma ShiftRepository.listAll", () => {
  it("maps a database row to the domain Shift with ISO 8601 UTC times", async () => {
    const repo = createPrismaShiftRepository(
      fakeSource([
        makeRow("s1", {
          eventId: "spring-fair",
          minStaff: 2,
          maxStaff: 4,
          cancelled: true,
          assignments: [{ userId: "vol-ana" }, { userId: "vol-ben" }],
        }),
      ]),
    );

    expect(await repo.listAll()).toEqual([
      {
        id: "s1",
        eventId: "spring-fair",
        start: "2026-12-01T09:00:00.000Z",
        end: "2026-12-01T12:00:00.000Z",
        minStaff: 2,
        maxStaff: 4,
        cancelled: true,
        assignedVolunteerIds: ["vol-ana", "vol-ben"],
      },
    ]);
  });

  it("returns an empty assignedVolunteerIds list for a shift with no assignments", async () => {
    const repo = createPrismaShiftRepository(fakeSource([makeRow("s1")]));

    const [shift] = await repo.listAll();

    expect(shift.assignedVolunteerIds).toEqual([]);
  });

  it("asks the database for all shifts ordered by start time, then id, with assignments in a stable order", async () => {
    const source = fakeSource([]);
    const repo = createPrismaShiftRepository(source);

    await repo.listAll();

    expect(source.calls).toEqual([
      {
        orderBy: [{ start: "asc" }, { id: "asc" }],
        include: { assignments: { select: { userId: true }, orderBy: { userId: "asc" } } },
      },
    ]);
  });
});
