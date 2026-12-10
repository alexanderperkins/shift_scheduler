import type { Prisma } from "@/generated/prisma/client";
import type { Shift } from "@/lib/domain/shift";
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

const listAllQuery = {
  orderBy: [{ start: "asc" }, { id: "asc" }],
  include: { assignments: { select: { userId: true }, orderBy: { userId: "asc" } } },
} satisfies Prisma.ShiftFindManyArgs;

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface ShiftRowSource {
  shift: {
    findMany(args: typeof listAllQuery): Promise<ShiftRow[]>;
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

export function createPrismaShiftRepository(db: ShiftRowSource): ShiftRepository {
  return {
    async listAll() {
      const rows = await db.shift.findMany(listAllQuery);
      return rows.map(toShift);
    },
  };
}
