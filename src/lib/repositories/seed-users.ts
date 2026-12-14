import type { Role, UserRecord } from "@/lib/domain/permissions";
import { DEMO_ORG_ID } from "@/lib/repositories/seed-events";

/** Demo users, all in the demo org. prisma/seed.ts upserts these; the in-memory user repository serves them. */
export const seedUsers: readonly { id: string; name: string; email: string; role: Role }[] = [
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
];

/** The seed users as the in-memory repository stores them. */
export const seedUserRecords: readonly UserRecord[] = seedUsers.map(({ id, name, role }) => ({
  id,
  name,
  memberships: [{ orgId: DEMO_ORG_ID, role }],
}));
