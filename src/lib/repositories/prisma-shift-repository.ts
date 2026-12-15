import type { Prisma } from "@/generated/prisma/client";
import type { Shift } from "@/lib/domain/shift";
import type { ShiftInput } from "@/lib/domain/shift-input";
import { checkSignup } from "@/lib/domain/signup";
import { checkWithdraw } from "@/lib/domain/withdraw";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

/** The columns this repository reads from the `Shift` table, plus its assignments. */
export type ShiftRow = {
  id: string;
  eventId: string;
  start: Date;
  end: Date;
  minStaff: number;
  maxStaff: number;
  cancelled: boolean;
  assignments: { userId: string }[];
};

export const include = {
  assignments: { select: { userId: true }, orderBy: { userId: "asc" } },
} satisfies Prisma.ShiftInclude;

export const order = [
  { start: "asc" },
  { id: "asc" },
] satisfies Prisma.ShiftOrderByWithRelationInput[];

type ShiftColumns = { start: Date; end: Date; minStaff: number; maxStaff: number };

/** The slice of a Prisma interactive-transaction client that signUp and withdraw use. */
export interface AssignmentTx {
  /** Tagged-template raw query: values are sent as parameters, never spliced into the SQL. */
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
  shift: {
    findUnique(args: { where: { id: string }; include: typeof include }): Promise<ShiftRow | null>;
    findMany(args: {
      where: { assignments: { some: { userId: string } } };
      orderBy: typeof order;
      include: typeof include;
    }): Promise<ShiftRow[]>;
  };
  shiftAssignment: {
    create(args: { data: { shiftId: string; userId: string } }): Promise<unknown>;
    delete(args: {
      where: { shiftId_userId: { shiftId: string; userId: string } };
    }): Promise<unknown>;
  };
  attendance: AttendanceLookup;
}

/** Reads whether a volunteer has an attendance record (has checked in) on a shift. */
export interface AttendanceLookup {
  findUnique(args: {
    where: { volunteerId_shiftId: { volunteerId: string; shiftId: string } };
    select: { id: true };
  }): Promise<{ id: string } | null>;
}

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface ShiftRowSource {
  $transaction<T>(fn: (tx: AssignmentTx) => Promise<T>): Promise<T>;
  shift: {
    findMany(args: {
      where?: { eventId: string };
      orderBy: typeof order;
      include: typeof include;
    }): Promise<ShiftRow[]>;
    findUnique(args: { where: { id: string }; include: typeof include }): Promise<ShiftRow | null>;
    create(args: {
      data: ShiftColumns & { eventId: string };
      include: typeof include;
    }): Promise<ShiftRow>;
    update(args: {
      where: { id: string };
      data: ShiftColumns | { cancelled: boolean };
      include: typeof include;
    }): Promise<ShiftRow>;
  };
}

export function toShift(row: ShiftRow): Shift {
  return {
    id: row.id,
    eventId: row.eventId,
    start: row.start.toISOString(),
    end: row.end.toISOString(),
    minStaff: row.minStaff,
    maxStaff: row.maxStaff,
    cancelled: row.cancelled,
    assignedVolunteerIds: row.assignments.map((a) => a.userId),
  };
}

function toColumns(input: ShiftInput): ShiftColumns {
  return {
    start: new Date(input.start),
    end: new Date(input.end),
    minStaff: input.minStaff,
    maxStaff: input.maxStaff,
  };
}

/**
 * Locks the volunteer's User row, then the Shift row, until the transaction ends. The User lock queues
 * a volunteer's own signups (no double-booking race); the Shift lock queues signups to one shift (no
 * maxStaff race). Always User first, then Shift, so two transactions can't deadlock.
 * Returns false when the shift does not exist.
 */
export async function lockVolunteerAndShift(
  tx: Pick<AssignmentTx, "$queryRaw">,
  volunteerId: string,
  shiftId: string,
): Promise<boolean> {
  const users = await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${volunteerId} FOR UPDATE`;
  if (!Array.isArray(users) || users.length === 0) throw new Error(`User ${volunteerId} not found`);
  const shifts = await tx.$queryRaw`SELECT "id" FROM "Shift" WHERE "id" = ${shiftId} FOR UPDATE`;
  return Array.isArray(shifts) && shifts.length > 0;
}

/** True when the volunteer has an attendance record on the shift, read inside the caller's transaction. */
export async function hasCheckedIn(
  tx: { attendance: AttendanceLookup },
  volunteerId: string,
  shiftId: string,
): Promise<boolean> {
  const row = await tx.attendance.findUnique({
    where: { volunteerId_shiftId: { volunteerId, shiftId } },
    select: { id: true },
  });
  return row !== null;
}

export function createPrismaShiftRepository(db: ShiftRowSource): ShiftRepository {
  return {
    async listAll() {
      const rows = await db.shift.findMany({ orderBy: order, include });
      return rows.map(toShift);
    },
    async listByEvent(eventId) {
      const rows = await db.shift.findMany({ where: { eventId }, orderBy: order, include });
      return rows.map(toShift);
    },
    async get(id) {
      const row = await db.shift.findUnique({ where: { id }, include });
      return row ? toShift(row) : null;
    },
    async create(eventId, input) {
      return toShift(await db.shift.create({ data: { eventId, ...toColumns(input) }, include }));
    },
    async update(id, input) {
      return toShift(await db.shift.update({ where: { id }, data: toColumns(input), include }));
    },
    async setCancelled(id, cancelled) {
      return toShift(await db.shift.update({ where: { id }, data: { cancelled }, include }));
    },
    async signUp(shiftId, volunteerId, now) {
      return db.$transaction(async (tx) => {
        if (!(await lockVolunteerAndShift(tx, volunteerId, shiftId))) {
          return { allowed: false, reason: "unknown-shift" } as const;
        }
        const target = await tx.shift.findUnique({ where: { id: shiftId }, include });
        const theirs = await tx.shift.findMany({
          where: { assignments: { some: { userId: volunteerId } } },
          orderBy: order,
          include,
        });
        const shifts = [target, ...theirs.filter((row) => row.id !== shiftId)]
          .filter((row): row is ShiftRow => row !== null)
          .map(toShift);
        const check = checkSignup(shifts, volunteerId, shiftId, now);
        if (check.allowed) {
          await tx.shiftAssignment.create({ data: { shiftId, userId: volunteerId } });
        }
        return check;
      });
    },
    async withdraw(shiftId, volunteerId, now) {
      return db.$transaction(async (tx) => {
        if (!(await lockVolunteerAndShift(tx, volunteerId, shiftId))) {
          return { allowed: false, reason: "unknown-shift" } as const;
        }
        const row = await tx.shift.findUnique({ where: { id: shiftId }, include });
        const checkedIn = await hasCheckedIn(tx, volunteerId, shiftId);
        const check = checkWithdraw(row ? toShift(row) : null, volunteerId, now, checkedIn);
        if (check.allowed) {
          await tx.shiftAssignment.delete({
            where: { shiftId_userId: { shiftId, userId: volunteerId } },
          });
        }
        return check;
      });
    },
  };
}
