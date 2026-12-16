/**
 * Demo data for local development. Run with `npx prisma db seed`.
 * Idempotent: every row is upserted by a fixed id, so running it twice is safe
 * and it never deletes rows that it didn't create.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type EventCategory } from "../src/generated/prisma/client";
import { seedAvailability } from "../src/lib/repositories/seed-availability";
import { CHECK_IN_DEMO_EVENT, checkInDemoAt } from "../src/lib/repositories/seed-check-in-demo";
import {
  DRAFT_DEMO_ORG,
  draftDemoAt,
  draftDemoEvents,
  draftDemoMemberships,
  draftDemoUsers,
} from "../src/lib/repositories/seed-draft-demo";
import { seedShifts } from "../src/lib/repositories/seed-shifts";
import { seedUsers } from "../src/lib/repositories/seed-users";
// Demo invite links (#20).
import { seedInvites } from "../src/lib/repositories/seed-invites";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("Set DATABASE_URL (and DIRECT_URL) in .env before seeding.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const org = { id: "org-demo", name: "Northeastern Volunteer Club", slug: "nu-volunteer-club" };

// Shared with the in-memory user repository, so demo sign-in finds the same users with or without a database.
const users = seedUsers;

const events: {
  id: string;
  name: string;
  category: EventCategory;
  address: string;
  description?: string;
  link?: string;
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
    description: "Sort and pack donated food for local pantries. Closed-toe shoes, please.",
    link: "https://example.org/food-drive",
    lat: 42.3393,
    lng: -71.0875,
  },
];

async function main(): Promise<void> {
  await prisma.org.upsert({ where: { id: org.id }, update: {}, create: org });

  for (const { role, ...user } of users) {
    await prisma.user.upsert({ where: { id: user.id }, update: {}, create: user });
    // The newcomer (role null) starts in no org.
    if (role === null) continue;
    await prisma.membership.upsert({
      where: { userId_orgId: { userId: user.id, orgId: org.id } },
      update: { role },
      create: { userId: user.id, orgId: org.id, role },
    });
  }

  // Both demo-org events are published (#21), as in seed-events.ts.
  for (const event of events) {
    await prisma.event.upsert({
      where: { id: event.id },
      update: {},
      create: { ...event, orgId: org.id, status: "PUBLISHED" },
    });
  }

  // Demo invite links (#20). Re-seeding resets them, so the open links work again for the next demo.
  for (const { id, usedAt, expiresAt, ...invite } of seedInvites) {
    const data = {
      ...invite,
      expiresAt: new Date(expiresAt),
      usedAt: usedAt ? new Date(usedAt) : null,
      usedById: usedAt ? "vol-ben" : null,
    };
    await prisma.invite.upsert({ where: { id }, update: data, create: { id, ...data } });
  }

  // Draft Test Club (#16): a second org with test data for the AI schedule draft.
  await prisma.org.upsert({ where: { id: DRAFT_DEMO_ORG.id }, update: {}, create: DRAFT_DEMO_ORG });
  for (const user of draftDemoUsers) {
    await prisma.user.upsert({ where: { id: user.id }, update: {}, create: user });
  }
  for (const { userId, role } of draftDemoMemberships) {
    await prisma.membership.upsert({
      where: { userId_orgId: { userId, orgId: DRAFT_DEMO_ORG.id } },
      update: { role },
      create: { userId, orgId: DRAFT_DEMO_ORG.id, role },
    });
  }
  // Park Cleanup stays a DRAFT (seed-draft-demo.ts), so Browse events (#21) has one hidden event.
  // `update: {}` keeps an existing row's status, so a database seeded earlier keeps it PUBLISHED.
  for (const { id, orgId, name, category, address, description, status } of draftDemoEvents) {
    await prisma.event.upsert({
      where: { id },
      update: {},
      create: { id, orgId, name, category, address, description, status: status ?? "DRAFT" },
    });
  }

  // Check-in demo (#18): one event in Draft Test Club whose shifts sit around the time of seeding.
  {
    const { id, orgId, name, category, address, description, status } = CHECK_IN_DEMO_EVENT;
    await prisma.event.upsert({
      where: { id },
      update: {},
      create: { id, orgId, name, category, address, description, status: status ?? "DRAFT" },
    });
  }

  // Re-seeding after the demo dates pass moves the Draft Test Club shifts forward (draftDemoAt), and
  // places the check-in demo shifts around now again (checkInDemoAt).
  const draftDemo = draftDemoAt(new Date().toISOString());
  const checkInDemo = checkInDemoAt(new Date().toISOString());
  for (const shift of [...seedShifts, ...draftDemo.shifts, ...checkInDemo.shifts]) {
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

  // Only the check-in demo's record: seed-attendance.ts sits on 2027 shifts that haven't happened yet.
  // Re-seeding resets it to checked out and unconfirmed.
  for (const { id, volunteerId, shiftId, checkIn, checkOut } of checkInDemo.attendance) {
    const data = {
      volunteerId,
      shiftId,
      checkIn: new Date(checkIn),
      checkOut: checkOut ? new Date(checkOut) : null,
      confirmedById: null,
      confirmedAt: null,
    };
    await prisma.attendance.upsert({ where: { id }, update: data, create: { id, ...data } });
  }

  for (const { id, volunteerId, start, end } of [...seedAvailability, ...draftDemo.availability]) {
    const data = { userId: volunteerId, start: new Date(start), end: new Date(end) };
    await prisma.availability.upsert({ where: { id }, update: data, create: { id, ...data } });
  }

  console.log(
    `Seeded 2 orgs, ${users.length + draftDemoUsers.length} users, ` +
      `${events.length + draftDemoEvents.length + 1} events, ` +
      `${seedShifts.length + draftDemo.shifts.length + checkInDemo.shifts.length} shifts, ` +
      `${checkInDemo.attendance.length} attendance records, ` +
      `${seedAvailability.length + draftDemo.availability.length} availability windows.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
