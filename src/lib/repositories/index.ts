import { getPrismaClient } from "@/lib/db/prisma";
import type { AttendanceRepository } from "@/lib/repositories/attendance-repository";
import type { AvailabilityRepository } from "@/lib/repositories/availability-repository";
import {
  createInMemoryAttendanceRepository,
  type InMemoryAttendanceRepository,
} from "@/lib/repositories/in-memory-attendance-repository";
import { createInMemoryAvailabilityRepository } from "@/lib/repositories/in-memory-availability-repository";
import type { DraftCooldownRepository } from "@/lib/repositories/draft-cooldown-repository";
import type { DraftRunRepository } from "@/lib/repositories/draft-run-repository";
import type { EventRepository } from "@/lib/repositories/event-repository";
import { createInMemoryDraftCooldownRepository } from "@/lib/repositories/in-memory-draft-cooldown-repository";
import { createInMemoryDraftRunRepository } from "@/lib/repositories/in-memory-draft-run-repository";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryInvitationRepository } from "@/lib/repositories/in-memory-invitation-repository";
import type { InvitationRepository } from "@/lib/repositories/invitation-repository";
import { createPrismaAttendanceRepository } from "@/lib/repositories/prisma-attendance-repository";
import { createPrismaInvitationRepository } from "@/lib/repositories/prisma-invitation-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import { createPrismaAvailabilityRepository } from "@/lib/repositories/prisma-availability-repository";
import { createPrismaDraftCooldownRepository } from "@/lib/repositories/prisma-draft-cooldown-repository";
import { createPrismaDraftRunRepository } from "@/lib/repositories/prisma-draft-run-repository";
import { createPrismaEventRepository } from "@/lib/repositories/prisma-event-repository";
import {
  createInMemoryOrgRepository,
  withInMemoryMemberships,
  type InMemoryOrgRepository,
} from "@/lib/repositories/in-memory-org-repository";
import { createInMemoryUserRepository } from "@/lib/repositories/in-memory-user-repository";
import type { OrgRepository } from "@/lib/repositories/org-repository";
import { createPrismaOrgRepository } from "@/lib/repositories/prisma-org-repository";
import { createPrismaShiftRepository } from "@/lib/repositories/prisma-shift-repository";
import { CHECK_IN_DEMO_EVENT, checkInDemoAt } from "@/lib/repositories/seed-check-in-demo";
import { seedAttendance } from "@/lib/repositories/seed-attendance";
import { seedAvailability } from "@/lib/repositories/seed-availability";
import { DRAFT_DEMO_ORG, draftDemoAt, draftDemoEvents } from "@/lib/repositories/seed-draft-demo";
import { createPrismaUserRepository } from "@/lib/repositories/prisma-user-repository";
import { DEMO_ORG, seedEvents } from "@/lib/repositories/seed-events";
import { seedInvites } from "@/lib/repositories/seed-invites";
import { seedShifts } from "@/lib/repositories/seed-shifts";
import { seedUserRecords } from "@/lib/repositories/seed-users";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";
import type { UserRepository } from "@/lib/repositories/user-repository";

export type { AttendanceRepository } from "@/lib/repositories/attendance-repository";
export type { AvailabilityRepository } from "@/lib/repositories/availability-repository";
export type { DraftRunRepository } from "@/lib/repositories/draft-run-repository";
export type { EventRepository } from "@/lib/repositories/event-repository";
export type { InvitationRepository } from "@/lib/repositories/invitation-repository";
export type { OrgRepository } from "@/lib/repositories/org-repository";
export type { ShiftRepository } from "@/lib/repositories/shift-repository";
export type { UserRepository } from "@/lib/repositories/user-repository";

// Cached on globalThis so in-memory edits survive Next.js dev module reloads within one server process.
const cache = globalThis as unknown as {
  shiftRepository?: ShiftRepository;
  eventRepository?: EventRepository;
  availabilityRepository?: AvailabilityRepository;
  attendanceRepository?: AttendanceRepository;
  inMemoryAttendanceRepository?: InMemoryAttendanceRepository;
  draftRunRepository?: DraftRunRepository;
  invitationRepository?: InvitationRepository;
  draftCooldownRepository?: DraftCooldownRepository;
  userRepository?: UserRepository;
  orgRepository?: OrgRepository;
  inMemoryOrgRepository?: InMemoryOrgRepository;
};

/**
 * The app's shift repository: PostgreSQL through Prisma when DATABASE_URL is set,
 * otherwise in-memory demo data (so the app and unit tests run without a database).
 */
export function getShiftRepository(): ShiftRepository {
  cache.shiftRepository ??= process.env.DATABASE_URL
    ? createPrismaShiftRepository(getPrismaClient())
    : createInMemoryShiftRepository(
        [
          ...seedShifts,
          ...draftDemoAt(new Date().toISOString()).shifts,
          ...checkInDemoAt(new Date().toISOString()).shifts,
        ],
        {
          hasCheckedIn: (shiftId, volunteerId) =>
            inMemoryAttendance().hasRecord(shiftId, volunteerId),
        },
      );
  return cache.shiftRepository;
}

/** The app's user repository, chosen the same way as the shift repository. Reads memberships fresh on every call. */
export function getUserRepository(): UserRepository {
  cache.userRepository ??= process.env.DATABASE_URL
    ? createPrismaUserRepository(getPrismaClient())
    : withInMemoryMemberships(createInMemoryUserRepository(seedUserRecords), inMemoryOrgs());
  return cache.userRepository;
}

/** Without a database, orgs and memberships live in one in-memory store that the user repository also reads. */
function inMemoryOrgs(): InMemoryOrgRepository {
  cache.inMemoryOrgRepository ??= createInMemoryOrgRepository(
    [DEMO_ORG, DRAFT_DEMO_ORG],
    seedUserRecords,
    seedInvites,
  );
  return cache.inMemoryOrgRepository;
}

/** The app's org repository (orgs, memberships, invites; issue #20), chosen the same way as the shift repository. */
export function getOrgRepository(): OrgRepository {
  cache.orgRepository ??= process.env.DATABASE_URL
    ? createPrismaOrgRepository(getPrismaClient())
    : inMemoryOrgs();
  return cache.orgRepository;
}

/** The app's event repository, chosen the same way as the shift repository. */
export function getEventRepository(): EventRepository {
  cache.eventRepository ??= process.env.DATABASE_URL
    ? createPrismaEventRepository(getPrismaClient())
    : createInMemoryEventRepository([...seedEvents, ...draftDemoEvents, CHECK_IN_DEMO_EVENT]);
  return cache.eventRepository;
}

/** The app's availability repository, chosen the same way as the shift repository. */
export function getAvailabilityRepository(): AvailabilityRepository {
  cache.availabilityRepository ??= process.env.DATABASE_URL
    ? createPrismaAvailabilityRepository(getPrismaClient())
    : createInMemoryAvailabilityRepository([
        ...seedAvailability,
        ...draftDemoAt(new Date().toISOString()).availability,
      ]);
  return cache.availabilityRepository;
}

/** Without a database, attendance lives in one in-memory store that the shift repository's withdraw also reads. */
function inMemoryAttendance(): InMemoryAttendanceRepository {
  cache.inMemoryAttendanceRepository ??= createInMemoryAttendanceRepository(
    [...seedAttendance, ...checkInDemoAt(new Date().toISOString()).attendance],
    {
      getShift: (id) => getShiftRepository().get(id),
    },
  );
  return cache.inMemoryAttendanceRepository;
}

/** The app's attendance repository (issue #18), chosen the same way as the shift repository. */
export function getAttendanceRepository(): AttendanceRepository {
  cache.attendanceRepository ??= process.env.DATABASE_URL
    ? createPrismaAttendanceRepository(getPrismaClient())
    : inMemoryAttendance();
  return cache.attendanceRepository;
}

/** The app's schedule draft repository (issue #16), chosen the same way as the shift repository. */
export function getDraftRunRepository(): DraftRunRepository {
  cache.draftRunRepository ??= process.env.DATABASE_URL
    ? createPrismaDraftRunRepository(getPrismaClient())
    : createInMemoryDraftRunRepository();
  return cache.draftRunRepository;
}

/**
 * The app's invitation repository (issue #17), chosen the same way as the shift repository.
 * In memory it writes assignments through the app's shift repository and publishes through its
 * event repository, so all three stay in step.
 */
export function getInvitationRepository(): InvitationRepository {
  cache.invitationRepository ??= process.env.DATABASE_URL
    ? createPrismaInvitationRepository(getPrismaClient())
    : createInMemoryInvitationRepository({
        shifts: getShiftRepository(),
        events: getEventRepository(),
        drafts: getDraftRunRepository(),
      });
  return cache.invitationRepository;
}

/** When each event's last paid draft started (the draft cooldown), chosen the same way. */
export function getDraftCooldownRepository(): DraftCooldownRepository {
  cache.draftCooldownRepository ??= process.env.DATABASE_URL
    ? createPrismaDraftCooldownRepository(getPrismaClient())
    : createInMemoryDraftCooldownRepository();
  return cache.draftCooldownRepository;
}
