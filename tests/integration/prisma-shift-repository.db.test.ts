import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { createPrismaShiftRepository } from "@/lib/repositories/prisma-shift-repository";
import { seedShifts } from "@/lib/repositories/seed-shifts";

// Opt-in: runs only when TEST_DATABASE_URL points at a migrated and seeded database
// (`npx prisma migrate deploy && npx prisma db seed`). Skipped in a normal `npm test`.
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("Prisma ShiftRepository against PostgreSQL", () => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url ?? "" }) });
  afterAll(() => prisma.$disconnect());

  it("returns the seeded shifts with the same data as the in-memory seed", async () => {
    const shifts = await createPrismaShiftRepository(prisma).listAll();
    const seeded = shifts.filter((s) => seedShifts.some((seed) => seed.id === s.id));

    const expected = [...seedShifts]
      .map((s) => ({ ...s, assignedVolunteerIds: [...s.assignedVolunteerIds].sort() }))
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.id.localeCompare(b.id));
    expect(seeded).toEqual(expected);
  });
});
