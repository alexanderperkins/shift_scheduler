/**
 * Demo data for local development. Run with `npx prisma db seed`.
 * Idempotent: every row is upserted by a fixed id, so running it twice is safe
 * and it never deletes rows that it didn't create.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type EventCategory, type Role } from "../src/generated/prisma/client";
import { seedAvailability } from "../src/lib/repositories/seed-availability";
import { seedShifts } from "../src/lib/repositories/seed-shifts";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("Set DATABASE_URL (and DIRECT_URL) in .env before seeding.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const org = { id: "org-demo", name: "Northeastern Volunteer Club", slug: "nu-volunteer-club" };

const users: { id: string; name: string; email: string; role: Role }[] = [
  { id: "user-admin", name: "Avery Admin", email: "admin@example.com", role: "ORG_ADMIN" },
  {
    id: "user-organizer",
    name: "Olivia Organizer",
    email: "organizer@example.com",
    role: "ORGANIZER",
  },
  // Volunteer ids match `assignedVolunteerIds` in src/lib/repositories/seed-shifts.ts.
  { id: "vol-ana", name: "Ana", email: "ana@example.com", role: "VOLUNTEER" },
  { id: "vol-ben", name: "Ben", email: "ben@example.com", role: "VOLUNTEER" },
  { id: "vol-cho", name: "Cho", email: "cho@example.com", role: "VOLUNTEER" },
  { id: "vol-dev", name: "Dev", email: "dev@example.com", role: "VOLUNTEER" },
  { id: "vol-eli", name: "Eli", email: "eli@example.com", role: "VOLUNTEER" },
];

const events: {
  id: string;
  name: string;
  category: EventCategory;
  address: string;
  lat: number;
  lng: number;
}[] = [
  {
    id: "spring-fair",
    name: "Spring Fair",
    category: "COMMUNITY",
    address: "Centennial Common, 360 Huntington Ave, Boston, MA",
    lat: 42.3398,
    lng: -71.0892,
  },
  {
    id: "food-drive",
    name: "Food Drive",
    category: "HEALTH",
    address: "Curry Student Center, 346 Huntington Ave, Boston, MA",
    lat: 42.3393,
    lng: -71.0875,
  },
];

async function main(): Promise<void> {
  await prisma.org.upsert({ where: { id: org.id }, update: {}, create: org });

  for (const { role, ...user } of users) {
    await prisma.user.upsert({ where: { id: user.id }, update: {}, create: user });
    await prisma.membership.upsert({
      where: { userId_orgId: { userId: user.id, orgId: org.id } },
      update: { role },
      create: { userId: user.id, orgId: org.id, role },
    });
  }

  for (const event of events) {
    await prisma.event.upsert({
      where: { id: event.id },
      update: {},
      create: { ...event, orgId: org.id, status: "PUBLISHED" },
    });
  }

  for (const shift of seedShifts) {
    const data = {
      eventId: shift.eventId,
      start: new Date(shift.start),
      end: new Date(shift.end),
      minStaff: shift.minStaff,
      maxStaff: shift.maxStaff,
      cancelled: shift.cancelled,
    };
    await prisma.shift.upsert({
      where: { id: shift.id },
      update: data,
      create: { id: shift.id, ...data },
    });
    await prisma.shiftAssignment.createMany({
      data: shift.assignedVolunteerIds.map((userId) => ({ shiftId: shift.id, userId })),
      skipDuplicates: true,
    });
  }

  for (const { id, volunteerId, start, end } of seedAvailability) {
    const data = { userId: volunteerId, start: new Date(start), end: new Date(end) };
    await prisma.availability.upsert({ where: { id }, update: data, create: { id, ...data } });
  }

  console.log(
    `Seeded 1 org, ${users.length} users, ${events.length} events, ${seedShifts.length} shifts, ` +
      `${seedAvailability.length} availability windows.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
