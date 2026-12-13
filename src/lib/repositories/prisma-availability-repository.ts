import type { Prisma } from "@/generated/prisma/client";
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
      where?: { userId: string };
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

export function createPrismaAvailabilityRepository(
  _db: AvailabilityRowSource,
): AvailabilityRepository {
  throw new Error("not implemented");
}
