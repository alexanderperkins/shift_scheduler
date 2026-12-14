import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { planAddWindow } from "@/lib/domain/availability";
import { createPrismaAvailabilityRepository } from "@/lib/repositories/prisma-availability-repository";
import { seedAvailability } from "@/lib/repositories/seed-availability";

// Opt-in: runs only when TEST_DATABASE_URL points at a migrated and seeded database
// (`npx prisma migrate deploy && npx prisma db seed`). Skipped in a normal `npm test`.
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("Prisma AvailabilityRepository against PostgreSQL", () => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url ?? "" }) });
  const repo = createPrismaAvailabilityRepository(prisma);
  afterAll(async () => {
    await prisma.availability.deleteMany({ where: { userId: "vol-dev" } });
    await prisma.$disconnect();
  });

  it("returns the seeded windows with the same data as the in-memory seed", async () => {
    const seeded = (
      await repo.listByVolunteers([...new Set(seedAvailability.map((s) => s.volunteerId))])
    ).filter((w) => seedAvailability.some((s) => s.id === w.id));
    expect(seeded).toEqual(
      [...seedAvailability].sort(
        (a, b) =>
          a.volunteerId.localeCompare(b.volunteerId) || Date.parse(a.start) - Date.parse(b.start),
      ),
    );
  });

  it("merges, then removes, a volunteer's windows in the database", async () => {
    const first = await repo.add(
      {
        volunteerId: "vol-dev",
        start: "2026-12-20T09:00:00.000Z",
        end: "2026-12-20T11:00:00.000Z",
      },
      [],
    );
    const added = {
      volunteerId: "vol-dev",
      start: "2026-12-20T11:00:00.000Z",
      end: "2026-12-20T13:00:00.000Z",
    };
    const plan = planAddWindow(await repo.listByVolunteer("vol-dev"), added);
    expect(plan.absorbedIds).toEqual([first.id]);

    const merged = await repo.add(plan.window, plan.absorbedIds);

    expect(await repo.listByVolunteer("vol-dev")).toEqual([
      {
        id: merged.id,
        volunteerId: "vol-dev",
        start: "2026-12-20T09:00:00.000Z",
        end: "2026-12-20T13:00:00.000Z",
      },
    ]);
    expect(await repo.remove("vol-ana", merged.id)).toBe(false);
    expect(await repo.remove("vol-dev", merged.id)).toBe(true);
    expect(await repo.listByVolunteer("vol-dev")).toEqual([]);
  });

  it("rejects a window whose end is not after its start", async () => {
    await expect(
      repo.add(
        {
          volunteerId: "vol-dev",
          start: "2026-12-20T09:00:00.000Z",
          end: "2026-12-20T09:00:00.000Z",
        },
        [],
      ),
    ).rejects.toThrow();
  });
});
