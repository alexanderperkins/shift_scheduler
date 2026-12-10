import { getPrismaClient } from "@/lib/db/prisma";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import { createPrismaShiftRepository } from "@/lib/repositories/prisma-shift-repository";
import { seedShifts } from "@/lib/repositories/seed-shifts";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

export type { ShiftRepository } from "@/lib/repositories/shift-repository";

let shiftRepository: ShiftRepository | undefined;

/**
 * The app's shift repository: PostgreSQL through Prisma when DATABASE_URL is set,
 * otherwise in-memory demo data (so the app and unit tests run without a database).
 */
export function getShiftRepository(): ShiftRepository {
  shiftRepository ??= process.env.DATABASE_URL
    ? createPrismaShiftRepository(getPrismaClient())
    : createInMemoryShiftRepository(seedShifts);
  return shiftRepository;
}
