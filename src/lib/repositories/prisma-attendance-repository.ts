import type { Prisma } from "@/generated/prisma/client";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import { canCheckIn, canCheckOut, canConfirm } from "@/lib/domain/check-in";
import type { AttendanceRepository } from "@/lib/repositories/attendance-repository";
import {
  include as shiftInclude,
  lockVolunteerAndShift,
  toShift,
  type ShiftRow,
} from "@/lib/repositories/prisma-shift-repository";

/** The columns this repository reads from the `Attendance` table. */
export type AttendanceRow = {
  id: string;
  volunteerId: string;
  shiftId: string;
  checkIn: Date;
  checkOut: Date | null;
  confirmedById: string | null;
};

export const attendanceSelect = {
  id: true,
  volunteerId: true,
  shiftId: true,
  checkIn: true,
  checkOut: true,
  confirmedById: true,
} satisfies Prisma.AttendanceSelect;

export const attendanceOrder = [
  { checkIn: "asc" },
  { id: "asc" },
] satisfies Prisma.AttendanceOrderByWithRelationInput[];

type VolunteerShift = { volunteerId_shiftId: { volunteerId: string; shiftId: string } };

/** The slice of a Prisma interactive-transaction client that checkIn uses. */
export interface AttendanceTx {
  /** Tagged-template raw query: values are sent as parameters, never spliced into the SQL. */
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
  shift: {
    findUnique(args: {
      where: { id: string };
      include: typeof shiftInclude;
    }): Promise<ShiftRow | null>;
  };
  attendance: {
    findUnique(args: {
      where: VolunteerShift;
      select: typeof attendanceSelect;
    }): Promise<AttendanceRow | null>;
    create(args: {
      data: { volunteerId: string; shiftId: string; checkIn: Date };
    }): Promise<unknown>;
  };
}

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface AttendanceRowSource {
  $transaction<T>(fn: (tx: AttendanceTx) => Promise<T>): Promise<T>;
  attendance: {
    findMany(args: {
      where: { volunteerId: string } | { shiftId: { in: string[] } };
      orderBy: typeof attendanceOrder;
      select: typeof attendanceSelect;
    }): Promise<AttendanceRow[]>;
    findUnique(args: {
      where: { id: string } | VolunteerShift;
      select: typeof attendanceSelect;
    }): Promise<AttendanceRow | null>;
    updateMany(args: {
      where:
        | { id: string; checkOut: null; volunteerId: string }
        | { id: string; confirmedById: null; checkOut: { not: null } };
      data: { checkOut: Date } | { confirmedById: string; confirmedAt: Date };
    }): Promise<{ count: number }>;
  };
}

function toRecord(row: AttendanceRow): AttendanceRecord {
  return {
    id: row.id,
    volunteerId: row.volunteerId,
    shiftId: row.shiftId,
    checkIn: row.checkIn.toISOString(),
    checkOut: row.checkOut ? row.checkOut.toISOString() : null,
    confirmed: row.confirmedById !== null,
  };
}

export function createPrismaAttendanceRepository(db: AttendanceRowSource): AttendanceRepository {
  async function list(where: { volunteerId: string } | { shiftId: { in: string[] } }) {
    const rows = await db.attendance.findMany({
      where,
      orderBy: attendanceOrder,
      select: attendanceSelect,
    });
    return rows.map(toRecord);
  }

  async function findOne(where: { id: string } | VolunteerShift) {
    const row = await db.attendance.findUnique({ where, select: attendanceSelect });
    return row ? toRecord(row) : null;
  }

  return {
    async listByVolunteer(volunteerId) {
      return list({ volunteerId });
    },
    async listByShifts(shiftIds) {
      return shiftIds.length === 0 ? [] : list({ shiftId: { in: [...shiftIds] } });
    },
    async get(id) {
      return findOne({ id });
    },
    // Same lock order as sign-up and withdraw (User, then Shift), so a check-in and a withdraw of the
    // same volunteer on the same shift run one after the other and can't deadlock.
    async checkIn(shiftId, volunteerId, now) {
      return db.$transaction(async (tx) => {
        if (!(await lockVolunteerAndShift(tx, volunteerId, shiftId))) {
          return { allowed: false, reason: "unknown-shift" } as const;
        }
        const row = await tx.shift.findUnique({ where: { id: shiftId }, include: shiftInclude });
        if (!row) return { allowed: false, reason: "unknown-shift" } as const;
        const shift = toShift(row);
        if (!shift.assignedVolunteerIds.includes(volunteerId)) {
          return { allowed: false, reason: "not-assigned" } as const;
        }
        const existing = await tx.attendance.findUnique({
          where: { volunteerId_shiftId: { volunteerId, shiftId } },
          select: attendanceSelect,
        });
        const attendance = existing ? toRecord(existing) : null;
        const check = canCheckIn({ volunteerId, shift, attendance }, { id: volunteerId }, now);
        if (check.allowed) {
          await tx.attendance.create({ data: { volunteerId, shiftId, checkIn: new Date(now) } });
        }
        return check;
      });
    },
    async checkOut(shiftId, volunteerId, now) {
      const record = await findOne({ volunteerId_shiftId: { volunteerId, shiftId } });
      const check = canCheckOut(record, { id: volunteerId }, now);
      if (!check.allowed || !record) return check;
      const { count } = await db.attendance.updateMany({
        where: { id: record.id, checkOut: null, volunteerId },
        data: { checkOut: new Date(now) },
      });
      return count === 1 ? check : { allowed: false, reason: "already-checked-out" };
    },
    async confirm(id, confirmedById, now) {
      const record = await findOne({ id });
      if (!record) return { allowed: false, reason: "unknown-record" };
      const check = canConfirm(record);
      if (!check.allowed) return check;
      const { count } = await db.attendance.updateMany({
        where: { id, confirmedById: null, checkOut: { not: null } },
        data: { confirmedById, confirmedAt: new Date(now) },
      });
      return count === 1 ? check : { allowed: false, reason: "already-confirmed" };
    },
  };
}
