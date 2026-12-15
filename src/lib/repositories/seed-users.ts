import type { Role, UserRecord } from "@/lib/domain/permissions";
import {
  draftDemoMemberships,
  draftDemoUsers,
  DRAFT_DEMO_ORG,
} from "@/lib/repositories/seed-draft-demo";
import { DEMO_ORG_ID } from "@/lib/repositories/seed-events";

/**
 * Demo users. prisma/seed.ts upserts these; the in-memory user repository serves them. Everyone but the
 * newcomer (role null) is in the demo org.
 */
export const seedUsers: readonly { id: string; name: string; email: string; role: Role | null }[] =
  [
    { id: "user-admin", name: "Avery Admin", email: "admin@example.com", role: "ORG_ADMIN" },
    {
      id: "user-organizer",
      name: "Olivia Organizer",
      email: "organizer@example.com",
      role: "ORGANIZER",
    },
    // Volunteer ids match `assignedVolunteerIds` in seed-shifts.ts.
    { id: "vol-ana", name: "Ana", email: "ana@example.com", role: "VOLUNTEER" },
    { id: "vol-ben", name: "Ben", email: "ben@example.com", role: "VOLUNTEER" },
    { id: "vol-cho", name: "Cho", email: "cho@example.com", role: "VOLUNTEER" },
    { id: "vol-dev", name: "Dev", email: "dev@example.com", role: "VOLUNTEER" },
    { id: "vol-eli", name: "Eli", email: "eli@example.com", role: "VOLUNTEER" },
    // In no org yet: signs in to create an org or to accept one of the seeded invite links (#20).
    { id: "user-newcomer", name: "Nora Newcomer", email: "nora@example.com", role: null },
  ];

/** Memberships in the Draft Test Club org (seed-draft-demo.ts), by user id. */
function draftDemoMembershipsOf(userId: string) {
  return draftDemoMemberships
    .filter((m) => m.userId === userId)
    .map((m) => ({ orgId: DRAFT_DEMO_ORG.id, role: m.role }));
}

/** The seed users, plus the Draft Test Club volunteers, as the in-memory repository stores them. */
export const seedUserRecords: readonly UserRecord[] = [
  ...seedUsers.map(({ id, name, role }) => ({
    id,
    name,
    memberships: [...(role ? [{ orgId: DEMO_ORG_ID, role }] : []), ...draftDemoMembershipsOf(id)],
  })),
  ...draftDemoUsers.map(({ id, name }) => ({ id, name, memberships: draftDemoMembershipsOf(id) })),
];
