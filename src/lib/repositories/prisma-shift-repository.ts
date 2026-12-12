import type { Prisma } from "@/generated/prisma/client";
import type { Shift } from "@/lib/domain/shift";
import type { ShiftInput } from "@/lib/domain/shift-input";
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

const include = {
  assignments: { select: { userId: true }, orderBy: { userId: "asc" } },
} satisfies Prisma.ShiftInclude;

const order = [{ start: "asc" }, { id: "asc" }] satisfies Prisma.ShiftOrderByWithRelationInput[];

type ShiftColumns = { start: Date; end: Date; minStaff: number; maxStaff: number };

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface ShiftRowSource {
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

function toShift(row: ShiftRow): Shift {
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
  };
}
