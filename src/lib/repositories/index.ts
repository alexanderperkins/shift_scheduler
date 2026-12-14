import { getPrismaClient } from "@/lib/db/prisma";
import type { AttendanceRepository } from "@/lib/repositories/attendance-repository";
import type { AvailabilityRepository } from "@/lib/repositories/availability-repository";
import { createInMemoryAttendanceRepository } from "@/lib/repositories/in-memory-attendance-repository";
import { createInMemoryAvailabilityRepository } from "@/lib/repositories/in-memory-availability-repository";
import type { EventRepository } from "@/lib/repositories/event-repository";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import { createPrismaAvailabilityRepository } from "@/lib/repositories/prisma-availability-repository";
import { createPrismaEventRepository } from "@/lib/repositories/prisma-event-repository";
import { createInMemoryUserRepository } from "@/lib/repositories/in-memory-user-repository";
import { createPrismaShiftRepository } from "@/lib/repositories/prisma-shift-repository";
import { seedAttendance } from "@/lib/repositories/seed-attendance";
import { seedAvailability } from "@/lib/repositories/seed-availability";
import { createPrismaUserRepository } from "@/lib/repositories/prisma-user-repository";
import { seedEvents } from "@/lib/repositories/seed-events";
import { seedShifts } from "@/lib/repositories/seed-shifts";
import { seedUserRecords } from "@/lib/repositories/seed-users";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";
import type { UserRepository } from "@/lib/repositories/user-repository";

export type { AttendanceRepository } from "@/lib/repositories/attendance-repository";
export type { AvailabilityRepository } from "@/lib/repositories/availability-repository";
export type { EventRepository } from "@/lib/repositories/event-repository";
export type { ShiftRepository } from "@/lib/repositories/shift-repository";
export type { UserRepository } from "@/lib/repositories/user-repository";

// Cached on globalThis so in-memory edits survive Next.js dev module reloads within one server process.
const cache = globalThis as unknown as {
  shiftRepository?: ShiftRepository;
  eventRepository?: EventRepository;
  availabilityRepository?: AvailabilityRepository;
  userRepository?: UserRepository;
  attendanceRepository?: AttendanceRepository;
};

/**
 * The app's shift repository: PostgreSQL through Prisma when DATABASE_URL is set,
 * otherwise in-memory demo data (so the app and unit tests run without a database).
 */
export function getShiftRepository(): ShiftRepository {
  cache.shiftRepository ??= process.env.DATABASE_URL
    ? createPrismaShiftRepository(getPrismaClient())
    : createInMemoryShiftRepository(seedShifts);
  return cache.shiftRepository;
}

/** The app's user repository, chosen the same way as the shift repository. Reads memberships fresh on every call. */
export function getUserRepository(): UserRepository {
  cache.userRepository ??= process.env.DATABASE_URL
    ? createPrismaUserRepository(getPrismaClient())
    : createInMemoryUserRepository(seedUserRecords);
  return cache.userRepository;
}

/** The app's event repository, chosen the same way as the shift repository. */
export function getEventRepository(): EventRepository {
  cache.eventRepository ??= process.env.DATABASE_URL
    ? createPrismaEventRepository(getPrismaClient())
    : createInMemoryEventRepository(seedEvents);
  return cache.eventRepository;
}

/** The app's availability repository, chosen the same way as the shift repository. */
export function getAvailabilityRepository(): AvailabilityRepository {
  cache.availabilityRepository ??= process.env.DATABASE_URL
    ? createPrismaAvailabilityRepository(getPrismaClient())
    : createInMemoryAvailabilityRepository(seedAvailability);
  return cache.availabilityRepository;
}

/**
 * The app's attendance repository: always in-memory demo data for now, even with DATABASE_URL set.
 * #18 adds the Prisma version (and the Attendance table); until then no hours can be confirmed in the
 * database, so past shifts there show "Pending".
 */
export function getAttendanceRepository(): AttendanceRepository {
  cache.attendanceRepository ??= createInMemoryAttendanceRepository(seedAttendance);
  return cache.attendanceRepository;
}
