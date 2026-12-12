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
      async findUnique(args) {
        calls.push(args);
        return rows.find((row) => row.id === args.where.id) ?? null;
      },
      async create(args) {
        calls.push(args);
        return makeRow("created", { ...args.data });
      },
      async update(args) {
        calls.push(args);
        return makeRow(args.where.id, { ...args.data });
      },
    },
  };
}

const withAssignments = {
  assignments: { select: { userId: true }, orderBy: { userId: "asc" } },
};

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

describe("Prisma ShiftRepository reads and writes", () => {
  const input = {
    start: "2026-12-19T14:00:00.000Z",
    end: "2026-12-19T17:00:00.000Z",
    minStaff: 2,
    maxStaff: 4,
  };

  it("lists one event's shifts ordered by start, then id", async () => {
    const source = fakeSource([makeRow("s1")]);

    const shifts = await createPrismaShiftRepository(source).listByEvent("e1");

    expect(shifts.map((s) => s.id)).toEqual(["s1"]);
    expect(source.calls).toEqual([
      {
        where: { eventId: "e1" },
        orderBy: [{ start: "asc" }, { id: "asc" }],
        include: withAssignments,
      },
    ]);
  });

  it("gets a shift by id, or null when there is none", async () => {
    const repo = createPrismaShiftRepository(fakeSource([makeRow("s1")]));

    expect((await repo.get("s1"))?.id).toBe("s1");
    expect(await repo.get("missing")).toBeNull();
  });

  it("creates a shift from validated input with Date columns", async () => {
    const source = fakeSource([]);

    const created = await createPrismaShiftRepository(source).create("e1", input);

    expect(source.calls).toEqual([
      {
        data: {
          eventId: "e1",
          start: new Date(input.start),
          end: new Date(input.end),
          minStaff: 2,
          maxStaff: 4,
        },
        include: withAssignments,
      },
    ]);
    expect(created).toMatchObject({ eventId: "e1", ...input, assignedVolunteerIds: [] });
  });

  it("updates only times and staffing", async () => {
    const source = fakeSource([]);

    await createPrismaShiftRepository(source).update("s1", input);

    expect(source.calls).toEqual([
      {
        where: { id: "s1" },
        data: { start: new Date(input.start), end: new Date(input.end), minStaff: 2, maxStaff: 4 },
        include: withAssignments,
      },
    ]);
  });

  it("cancels by updating the cancelled flag, never deleting", async () => {
    const source = fakeSource([]);

    const shift = await createPrismaShiftRepository(source).setCancelled("s1", true);

    expect(source.calls).toEqual([
      { where: { id: "s1" }, data: { cancelled: true }, include: withAssignments },
    ]);
    expect(shift.cancelled).toBe(true);
  });
});
