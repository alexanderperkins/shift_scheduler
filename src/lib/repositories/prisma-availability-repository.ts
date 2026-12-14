import type { Prisma } from "@/generated/prisma/client";
import type { Availability } from "@/lib/domain/availability";
import type { AvailabilityRepository } from "@/lib/repositories/availability-repository";

/** The columns this repository reads from the `Availability` table. */
export type AvailabilityRow = { id: string; userId: string; start: Date; end: Date };

const select = {
  id: true,
  userId: true,
  start: true,
  end: true,
} satisfies Prisma.AvailabilitySelect;

const order = [
  { userId: "asc" },
  { start: "asc" },
  { id: "asc" },
] satisfies Prisma.AvailabilityOrderByWithRelationInput[];

/** The availability table methods this repository uses, inside or outside a transaction. */
export interface AvailabilityTable {
  availability: {
    findMany(args: {
      where: { userId: string | { in: string[] } };
      orderBy: typeof order;
      select: typeof select;
    }): Promise<AvailabilityRow[]>;
    create(args: {
      data: { userId: string; start: Date; end: Date };
      select: typeof select;
    }): Promise<AvailabilityRow>;
    deleteMany(args: {
      where: { userId: string; id: string | { in: string[] } };
    }): Promise<{ count: number }>;
  };
}

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface AvailabilityRowSource extends AvailabilityTable {
  $transaction<T>(fn: (tx: AvailabilityTable) => Promise<T>): Promise<T>;
}

function toAvailability(row: AvailabilityRow): Availability {
  return {
    id: row.id,
    volunteerId: row.userId,
    start: row.start.toISOString(),
    end: row.end.toISOString(),
  };
}

export function createPrismaAvailabilityRepository(
  db: AvailabilityRowSource,
): AvailabilityRepository {
  return {
    async listByVolunteer(volunteerId) {
      const rows = await db.availability.findMany({
        where: { userId: volunteerId },
        orderBy: order,
        select,
      });
      return rows.map(toAvailability);
    },
    async listByVolunteers(volunteerIds) {
      if (volunteerIds.length === 0) return [];
      const rows = await db.availability.findMany({
        where: { userId: { in: [...volunteerIds] } },
        orderBy: order,
        select,
      });
      return rows.map(toAvailability);
    },
    async add(window, absorbedIds) {
      const userId = window.volunteerId;
      const row = await db.$transaction(async (tx) => {
        if (absorbedIds.length > 0) {
          // userId in the filter: another volunteer's ids are never deleted, whatever is passed.
          await tx.availability.deleteMany({ where: { userId, id: { in: [...absorbedIds] } } });
        }
        return tx.availability.create({
          data: { userId, start: new Date(window.start), end: new Date(window.end) },
          select,
        });
      });
      return toAvailability(row);
    },
    async remove(volunteerId, id) {
      const { count } = await db.availability.deleteMany({ where: { userId: volunteerId, id } });
      return count > 0;
    },
  };
}
