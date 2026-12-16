import { describe, expect, it } from "vitest";
import {
  createPrismaShiftRepository,
  type AssignmentTx,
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

type TxLog = [string, ...unknown[]][];

/** A fake transaction client over `rows` and existing user ids. Every call is logged in order. */
function fakeTx(
  rows: ShiftRow[],
  userIds: readonly string[],
  log: TxLog,
  checkedIn: readonly string[] = [],
): AssignmentTx {
  return {
    async $queryRaw(strings, ...values) {
      const sql = strings.join("?");
      log.push(["$queryRaw", sql, values]);
      const id = values[0];
      if (sql.includes('"User"')) return userIds.includes(String(id)) ? [{ id }] : [];
      return rows.some((row) => row.id === id) ? [{ id }] : [];
    },
    shift: {
      async findUnique(args) {
        log.push(["shift.findUnique", args]);
        return rows.find((row) => row.id === args.where.id) ?? null;
      },
      async findMany(args) {
        log.push(["shift.findMany", args]);
        const { userId } = args.where.assignments.some;
        return rows.filter((row) => row.assignments.some((a) => a.userId === userId));
      },
    },
    shiftAssignment: {
      async create(args) {
        log.push(["shiftAssignment.create", args]);
        return args.data;
      },
      async delete(args) {
        log.push(["shiftAssignment.delete", args]);
        return args.where.shiftId_userId;
      },
    },
    attendance: {
      async findUnique(args) {
        log.push(["attendance.findUnique", args]);
        const { volunteerId, shiftId } = args.where.volunteerId_shiftId;
        return checkedIn.includes(`${volunteerId}@${shiftId}`) ? { id: "att-1" } : null;
      },
    },
  };
}

function fakeSource(
  rows: ShiftRow[],
  userIds: readonly string[] = [],
  checkedIn: readonly string[] = [],
): ShiftRowSource & { calls: unknown[]; txLog: TxLog; transactions: number } {
  const calls: unknown[] = [];
  const txLog: TxLog = [];
  const source = {
    calls,
    txLog,
    transactions: 0,
    async $transaction<T>(fn: (tx: AssignmentTx) => Promise<T>): Promise<T> {
      source.transactions += 1;
      return fn(fakeTx(rows, userIds, txLog, checkedIn));
    },
    shift: {
      async findMany(args: Parameters<ShiftRowSource["shift"]["findMany"]>[0]) {
        calls.push(args);
        return rows;
      },
      async findUnique(args: Parameters<ShiftRowSource["shift"]["findUnique"]>[0]) {
        calls.push(args);
        return rows.find((row) => row.id === args.where.id) ?? null;
      },
      async create(args: Parameters<ShiftRowSource["shift"]["create"]>[0]) {
        calls.push(args);
        return makeRow("created", { ...args.data });
      },
      async update(args: Parameters<ShiftRowSource["shift"]["update"]>[0]) {
        calls.push(args);
        return makeRow(args.where.id, { ...args.data });
      },
    },
  };
  return source;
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

describe("Prisma ShiftRepository signUp and withdraw", () => {
  const NOW = "2026-11-30T00:00:00.000Z";
  const LOCK_USER = 'SELECT "id" FROM "User" WHERE "id" = ? FOR UPDATE';
  const LOCK_SHIFT = 'SELECT "id" FROM "Shift" WHERE "id" = ? FOR UPDATE';
  const byStart = [{ start: "asc" }, { id: "asc" }];

  it("locks the volunteer, then the shift, with parameterized SQL before reading, then creates the assignment in one transaction", async () => {
    const source = fakeSource([makeRow("s1")], ["vol-a"]);

    const result = await createPrismaShiftRepository(source).signUp("s1", "vol-a", NOW);

    expect(result).toEqual({ allowed: true });
    expect(source.transactions).toBe(1);
    expect(source.txLog).toEqual([
      ["$queryRaw", LOCK_USER, ["vol-a"]],
      ["$queryRaw", LOCK_SHIFT, ["s1"]],
      ["shift.findUnique", { where: { id: "s1" }, include: withAssignments }],
      [
        "shift.findMany",
        {
          where: { assignments: { some: { userId: "vol-a" } } },
          orderBy: byStart,
          include: withAssignments,
        },
      ],
      ["shiftAssignment.create", { data: { shiftId: "s1", userId: "vol-a" } }],
    ]);
  });

  it("checks overlap against the volunteer's other shifts and writes nothing when blocked", async () => {
    const source = fakeSource(
      [
        makeRow("mine", { assignments: [{ userId: "vol-a" }] }),
        makeRow("new", {
          start: new Date("2026-12-01T10:00:00.000Z"),
          end: new Date("2026-12-01T13:00:00.000Z"),
        }),
      ],
      ["vol-a"],
    );

    const result = await createPrismaShiftRepository(source).signUp("new", "vol-a", NOW);

    expect(result).toEqual({ allowed: false, reason: "overlap", conflictingShiftIds: ["mine"] });
    expect(source.txLog.map(([name]) => name)).not.toContain("shiftAssignment.create");
  });

  it("writes nothing when the shift is full", async () => {
    const source = fakeSource(
      [makeRow("s1", { maxStaff: 1, assignments: [{ userId: "vol-b" }] })],
      ["vol-a"],
    );

    expect(await createPrismaShiftRepository(source).signUp("s1", "vol-a", NOW)).toEqual({
      allowed: false,
      reason: "shift-full",
    });
    expect(source.txLog.map(([name]) => name)).not.toContain("shiftAssignment.create");
  });

  it("reports an unknown shift when the shift lock finds no row, without reading further", async () => {
    const source = fakeSource([], ["vol-a"]);

    expect(await createPrismaShiftRepository(source).signUp("missing", "vol-a", NOW)).toEqual({
      allowed: false,
      reason: "unknown-shift",
    });
    expect(source.txLog).toEqual([
      ["$queryRaw", LOCK_USER, ["vol-a"]],
      ["$queryRaw", LOCK_SHIFT, ["missing"]],
    ]);
  });

  it("rejects a volunteer with no user row", async () => {
    const source = fakeSource([makeRow("s1")], []);

    await expect(createPrismaShiftRepository(source).signUp("s1", "ghost", NOW)).rejects.toThrow(
      "User ghost not found",
    );
  });

  it("withdraws by deleting the assignment after the same locks", async () => {
    const source = fakeSource([makeRow("s1", { assignments: [{ userId: "vol-a" }] })], ["vol-a"]);

    expect(await createPrismaShiftRepository(source).withdraw("s1", "vol-a", NOW)).toEqual({
      allowed: true,
    });
    expect(source.transactions).toBe(1);
    expect(source.txLog).toEqual([
      ["$queryRaw", LOCK_USER, ["vol-a"]],
      ["$queryRaw", LOCK_SHIFT, ["s1"]],
      ["shift.findUnique", { where: { id: "s1" }, include: withAssignments }],
      [
        "attendance.findUnique",
        {
          where: { volunteerId_shiftId: { volunteerId: "vol-a", shiftId: "s1" } },
          select: { id: true },
        },
      ],
      ["shiftAssignment.delete", { where: { shiftId_userId: { shiftId: "s1", userId: "vol-a" } } }],
    ]);
  });

  it("deletes nothing once the volunteer has checked in", async () => {
    const source = fakeSource(
      [makeRow("s1", { assignments: [{ userId: "vol-a" }] })],
      ["vol-a"],
      ["vol-a@s1"],
    );

    expect(await createPrismaShiftRepository(source).withdraw("s1", "vol-a", NOW)).toEqual({
      allowed: false,
      reason: "checked-in",
    });
    expect(source.txLog.map(([name]) => name)).not.toContain("shiftAssignment.delete");
  });

  it("deletes nothing once the shift has started", async () => {
    const source = fakeSource([makeRow("s1", { assignments: [{ userId: "vol-a" }] })], ["vol-a"]);

    expect(
      await createPrismaShiftRepository(source).withdraw("s1", "vol-a", "2026-12-01T09:00:00.000Z"),
    ).toEqual({ allowed: false, reason: "shift-started" });
    expect(source.txLog.map(([name]) => name)).not.toContain("shiftAssignment.delete");
  });

  it("reports an unknown shift on withdraw when the shift lock finds no row", async () => {
    const source = fakeSource([], ["vol-a"]);

    expect(await createPrismaShiftRepository(source).withdraw("missing", "vol-a", NOW)).toEqual({
      allowed: false,
      reason: "unknown-shift",
    });
    expect(source.txLog).toHaveLength(2);
  });
});
