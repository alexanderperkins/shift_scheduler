import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, afterEach, describe, expect, it } from "vitest";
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

  it("lists only the shifts a volunteer is assigned to", async () => {
    const shifts = await createPrismaShiftRepository(prisma).listByVolunteer("vol-ana");
    const expected = seedShifts
      .filter((s) => s.assignedVolunteerIds.includes("vol-ana"))
      .map((s) => s.id)
      .sort();

    expect(shifts.every((s) => s.assignedVolunteerIds.includes("vol-ana"))).toBe(true);
    expect(
      shifts
        .map((s) => s.id)
        .filter((id) => expected.includes(id))
        .sort(),
    ).toEqual(expected);
  });

  describe("concurrent signups", () => {
    const repo = createPrismaShiftRepository(prisma);
    const NOW = "2026-12-13T00:00:00.000Z";
    const created: string[] = [];

    async function futureShift(start: string, end: string, maxStaff: number): Promise<string> {
      const shift = await repo.create("spring-fair", { start, end, minStaff: 0, maxStaff });
      created.push(shift.id);
      return shift.id;
    }

    // Deleting the test shifts cascades to their assignments.
    afterEach(async () => {
      await prisma.shift.deleteMany({ where: { id: { in: created.splice(0) } } });
    });

    it("lets only one of two simultaneous signups take the last spot", async () => {
      const id = await futureShift("2027-01-10T13:00:00.000Z", "2027-01-10T15:00:00.000Z", 1);

      const results = await Promise.all([
        repo.signUp(id, "vol-dev", NOW),
        repo.signUp(id, "vol-eli", NOW),
      ]);

      expect(results.filter((r) => r.allowed)).toHaveLength(1);
      expect(await prisma.shiftAssignment.count({ where: { shiftId: id } })).toBe(1);
    });

    it("lets a volunteer win only one of two overlapping shifts signed up for at once", async () => {
      const a = await futureShift("2027-01-11T13:00:00.000Z", "2027-01-11T15:00:00.000Z", 5);
      const b = await futureShift("2027-01-11T14:00:00.000Z", "2027-01-11T16:00:00.000Z", 5);

      const results = await Promise.all([
        repo.signUp(a, "vol-eli", NOW),
        repo.signUp(b, "vol-eli", NOW),
      ]);

      expect(results.filter((r) => r.allowed)).toHaveLength(1);
      expect(
        await prisma.shiftAssignment.count({
          where: { userId: "vol-eli", shiftId: { in: [a, b] } },
        }),
      ).toBe(1);
    });
  });
});
