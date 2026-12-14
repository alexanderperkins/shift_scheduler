import type { CurrentUser, Role } from "@/lib/domain/permissions";
import { DEMO_ORG_ID } from "@/lib/repositories/seed-events";

/** Demo users that match prisma/seed.ts. */
const DEMO_USERS: Readonly<Record<Role, CurrentUser>> = {
  ORGANIZER: {
    id: "user-organizer",
    name: "Olivia Organizer",
    memberships: [{ orgId: DEMO_ORG_ID, role: "ORGANIZER" }],
    orgId: DEMO_ORG_ID,
    role: "ORGANIZER",
  },
  ORG_ADMIN: {
    id: "user-admin",
    name: "Avery Admin",
    memberships: [{ orgId: DEMO_ORG_ID, role: "ORG_ADMIN" }],
    orgId: DEMO_ORG_ID,
    role: "ORG_ADMIN",
  },
  VOLUNTEER: {
    id: "vol-ana",
    name: "Ana",
    memberships: [{ orgId: DEMO_ORG_ID, role: "VOLUNTEER" }],
    orgId: DEMO_ORG_ID,
    role: "VOLUNTEER",
  },
};

function isRole(value: string | undefined): value is Role {
  return value !== undefined && Object.hasOwn(DEMO_USERS, value);
}

/**
 * STUB until auth and `requireRole` land: returns a demo user instead of the signed-in one.
 * Set DEMO_USER_ROLE to ORG_ADMIN, VOLUNTEER or SIGNED_OUT to try other roles; the default is ORGANIZER.
 * Callers must still check the role on the server for every mutation.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const role = process.env.DEMO_USER_ROLE;
  if (role === "SIGNED_OUT") return null;
  return DEMO_USERS[isRole(role) ? role : "ORGANIZER"];
}
