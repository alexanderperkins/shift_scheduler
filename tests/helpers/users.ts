import type { CurrentUser, Role } from "@/lib/domain/permissions";
import { DEMO_ORG_ID } from "@/lib/repositories/seed-events";

// The one place tests build signed-in users. If the CurrentUser shape changes (#11), change it here.

function userWithRole(id: string, orgId: string, role: Role): CurrentUser {
  return { id, name: id, memberships: [{ orgId, role }], orgId, role };
}

export function volunteer(id = "vol-eli", orgId = DEMO_ORG_ID): CurrentUser {
  return userWithRole(id, orgId, "VOLUNTEER");
}

export function organizer(id = "user-organizer", orgId = DEMO_ORG_ID): CurrentUser {
  return userWithRole(id, orgId, "ORGANIZER");
}

export function orgAdmin(id = "user-admin", orgId = DEMO_ORG_ID): CurrentUser {
  return userWithRole(id, orgId, "ORG_ADMIN");
}

export const signedOut = null;
