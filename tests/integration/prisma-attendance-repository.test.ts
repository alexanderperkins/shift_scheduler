import { describe, expect, it } from "vitest";
import {
  createPrismaAttendanceRepository,
  type AttendanceRow,
  type AttendanceRowSource,
  type AttendanceTx,
} from "@/lib/repositories/prisma-attendance-repository";
import type { ShiftRow } from "@/lib/repositories/prisma-shift-repository";

const VOL = "vol-a";
const DURING = "2026-12-05T13:30:00.000Z";

function shiftRow(overrides: Partial<ShiftRow> = {}): ShiftRow {
  return {
    id: "s1",
    eventId: "e1",
    start: new Date("2026-12-05T13:00:00.000Z"),
    end: new Date("2026-12-05T15:00:00.000Z"),
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignments: [{ userId: VOL }],
    ...overrides,
  };
}

function row(id: string, overrides: Partial<AttendanceRow> = {}): AttendanceRow {
  return {
    id,
    volunteerId: VOL,
    shiftId: "s1",
    checkIn: new Date("2026-12-05T12:50:00.000Z"),
    checkOut: null,
    confirmedById: null,
    ...overrides,
  };
}

type Log = [string, ...unknown[]][];

function fakeSource(
  rows: AttendanceRow[],
  shifts: ShiftRow[] = [shiftRow()],
  { updated = 1 }: { updated?: number } = {},
) {
  const log: Log = [];
  const byKey = (
    w: { id: string } | { volunteerId_shiftId: { volunteerId: string; shiftId: string } },
  ) =>
    "id" in w
      ? (rows.find((r) => r.id === w.id) ?? null)
      : (rows.find(
          (r) =>
            r.volunteerId === w.volunteerId_shiftId.volunteerId &&
            r.shiftId === w.volunteerId_shiftId.shiftId,
        ) ?? null);
  const tx: AttendanceTx = {
    async $queryRaw(strings, ...values) {
      const sql = strings.join("?");
      log.push(["$queryRaw", sql, values]);
      if (sql.includes('"User"')) return [{ id: values[0] }];
      return shifts.some((s) => s.id === values[0]) ? [{ id: values[0] }] : [];
    },
    shift: {
      async findUnique(args) {
        log.push(["shift.findUnique", args]);
        return shifts.find((s) => s.id === args.where.id) ?? null;
      },
    },
    attendance: {
      async findUnique(args) {
        log.push(["tx.attendance.findUnique", args]);
        return byKey(args.where);
      },
      async create(args) {
        log.push(["tx.attendance.create", args]);
        return args.data;
      },
    },
  };
  const source: AttendanceRowSource & { log: Log } = {
    log,
    async $transaction(fn) {
      log.push(["$transaction"]);
      return fn(tx);
    },
    attendance: {
      async findMany(args) {
        log.push(["attendance.findMany", args]);
        return rows;
      },
      async findUnique(args) {
        log.push(["attendance.findUnique", args]);
        return byKey(args.where);
      },
      async updateMany(args) {
        log.push(["attendance.updateMany", args]);
        return { count: updated };
      },
    },
  };
  return source;
}

const select = {
  id: true,
  volunteerId: true,
  shiftId: true,
  checkIn: true,
  checkOut: true,
  confirmedById: true,
};
const orderBy = [{ checkIn: "asc" }, { id: "asc" }];

describe("Prisma AttendanceRepository reads", () => {
  it("maps rows to records, with confirmed meaning a confirmer is set", async () => {
    const db = fakeSource([
      row("r1", {
        checkOut: new Date("2026-12-05T15:00:00.000Z"),
        confirmedById: "user-organizer",
      }),
      row("r2", { shiftId: "s2" }),
    ]);

    expect(await createPrismaAttendanceRepository(db).listByVolunteer(VOL)).toEqual([
      {
        id: "r1",
        volunteerId: VOL,
        shiftId: "s1",
        checkIn: "2026-12-05T12:50:00.000Z",
        checkOut: "2026-12-05T15:00:00.000Z",
        confirmed: true,
      },
      {
        id: "r2",
        volunteerId: VOL,
        shiftId: "s2",
        checkIn: "2026-12-05T12:50:00.000Z",
        checkOut: null,
        confirmed: false,
      },
    ]);
    expect(db.log).toEqual([
      ["attendance.findMany", { where: { volunteerId: VOL }, orderBy, select }],
    ]);
  });

  it("lists by shifts, and skips the query for no shifts", async () => {
    const db = fakeSource([row("r1")]);
    const repo = createPrismaAttendanceRepository(db);

    expect(await repo.listByShifts([])).toEqual([]);
    expect(db.log).toEqual([]);
    await repo.listByShifts(["s1", "s2"]);
    expect(db.log).toEqual([
      ["attendance.findMany", { where: { shiftId: { in: ["s1", "s2"] } }, orderBy, select }],
    ]);
  });

  it("gets one record or null", async () => {
    const repo = createPrismaAttendanceRepository(fakeSource([row("r1")]));

    expect((await repo.get("r1"))?.id).toBe("r1");
    expect(await repo.get("nope")).toBeNull();
  });
});

describe("Prisma AttendanceRepository.checkIn", () => {
  it("locks the volunteer and the shift, then adds the record", async () => {
    const db = fakeSource([]);

    expect(await createPrismaAttendanceRepository(db).checkIn("s1", VOL, DURING)).toEqual({
      allowed: true,
    });
    const steps = db.log.map(([step]) => step);
    expect(steps).toEqual([
      "$transaction",
      "$queryRaw",
      "$queryRaw",
      "shift.findUnique",
      "tx.attendance.findUnique",
      "tx.attendance.create",
    ]);
    expect(db.log[2][1]).toContain('"Shift"');
    expect(db.log.at(-1)).toEqual([
      "tx.attendance.create",
      { data: { volunteerId: VOL, shiftId: "s1", checkIn: new Date(DURING) } },
    ]);
  });

  it("reports an unknown shift without reading further", async () => {
    const db = fakeSource([], []);

    expect(await createPrismaAttendanceRepository(db).checkIn("s1", VOL, DURING)).toEqual({
      allowed: false,
      reason: "unknown-shift",
    });
    expect(db.log.map(([s]) => s)).not.toContain("tx.attendance.create");
  });

  it("refuses a volunteer who is not on the shift", async () => {
    const db = fakeSource([], [shiftRow({ assignments: [] })]);

    expect(await createPrismaAttendanceRepository(db).checkIn("s1", VOL, DURING)).toEqual({
      allowed: false,
      reason: "not-assigned",
    });
    expect(db.log.map(([s]) => s)).not.toContain("tx.attendance.create");
  });

  it("does not add a second record", async () => {
    const db = fakeSource([row("r1")]);

    expect(await createPrismaAttendanceRepository(db).checkIn("s1", VOL, DURING)).toEqual({
      allowed: false,
      reason: "already-checked-in",
    });
    expect(db.log.map(([s]) => s)).not.toContain("tx.attendance.create");
  });
});

describe("Prisma AttendanceRepository.checkOut", () => {
  it("sets the check-out with a conditional update on the open record", async () => {
    const db = fakeSource([row("r1")]);

    expect(await createPrismaAttendanceRepository(db).checkOut("s1", VOL, DURING)).toEqual({
      allowed: true,
    });
    expect(db.log.at(-1)).toEqual([
      "attendance.updateMany",
      {
        where: { id: "r1", checkOut: null, volunteerId: VOL },
        data: { checkOut: new Date(DURING) },
      },
    ]);
  });

  it("reports not-checked-in and writes nothing when there is no record", async () => {
    const db = fakeSource([]);

    expect(await createPrismaAttendanceRepository(db).checkOut("s1", VOL, DURING)).toEqual({
      allowed: false,
      reason: "not-checked-in",
    });
    expect(db.log.map(([s]) => s)).not.toContain("attendance.updateMany");
  });

  it("reports already-checked-out when a simultaneous check-out won", async () => {
    const db = fakeSource([row("r1")], undefined, { updated: 0 });

    expect(await createPrismaAttendanceRepository(db).checkOut("s1", VOL, DURING)).toEqual({
      allowed: false,
      reason: "already-checked-out",
    });
  });
});

describe("Prisma AttendanceRepository.confirm", () => {
  const out = { checkOut: new Date("2026-12-05T15:00:00.000Z") };

  it("confirms with a conditional update that records who and when", async () => {
    const db = fakeSource([row("r1", out)]);

    expect(
      await createPrismaAttendanceRepository(db).confirm("r1", "user-organizer", DURING),
    ).toEqual({
      allowed: true,
    });
    expect(db.log.at(-1)).toEqual([
      "attendance.updateMany",
      {
        where: { id: "r1", confirmedById: null, checkOut: { not: null } },
        data: { confirmedById: "user-organizer", confirmedAt: new Date(DURING) },
      },
    ]);
  });

  it("reports an unknown record and an open one without writing", async () => {
    const db = fakeSource([row("open")]);
    const repo = createPrismaAttendanceRepository(db);

    expect(await repo.confirm("nope", "u", DURING)).toEqual({
      allowed: false,
      reason: "unknown-record",
    });
    expect(await repo.confirm("open", "u", DURING)).toEqual({
      allowed: false,
      reason: "not-checked-out",
    });
    expect(db.log.map(([s]) => s)).not.toContain("attendance.updateMany");
  });

  it("reports already-confirmed when a simultaneous confirm won", async () => {
    const db = fakeSource([row("r1", out)], undefined, { updated: 0 });

    expect(await createPrismaAttendanceRepository(db).confirm("r1", "u", DURING)).toEqual({
      allowed: false,
      reason: "already-confirmed",
    });
  });
});
