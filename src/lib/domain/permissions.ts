/** A user's role in one org. Mirrors the `Role` enum in prisma/schema.prisma. */
export type Role = "ORG_ADMIN" | "ORGANIZER" | "VOLUNTEER";

export type Membership = { readonly orgId: string; readonly role: Role };

/**
 * The signed-in user, with their role in each org they belong to.
 * `orgId` and `role` are the primary membership (issue #11's `{ id, orgId, role }` shape), or null when there is none.
 */
export type CurrentUser = {
  readonly id: string;
  readonly name: string;
  readonly memberships: readonly Membership[];
  readonly orgId: string | null;
  readonly role: Role | null;
};

/** A user as stored: the name may be missing (e.g. a GitHub account without one). */
export type UserRecord = {
  readonly id: string;
  readonly name: string | null;
  readonly memberships: readonly Membership[];
};

const EVENT_MANAGER_ROLES: readonly Role[] = ["ORGANIZER", "ORG_ADMIN"];

/** True when `user` is an organizer or org admin of `orgId`. Signed-out visitors (null) never are. */
export function canManageEvents(user: CurrentUser | null, orgId: string): boolean {
  const membership = user?.memberships.find((m) => m.orgId === orgId);
  return membership !== undefined && EVENT_MANAGER_ROLES.includes(membership.role);
}

/** The first org the user organizes or administers, or null when there is none. */
export function managedOrgId(user: CurrentUser | null): string | null {
  return user?.memberships.find((m) => EVENT_MANAGER_ROLES.includes(m.role))?.orgId ?? null;
}

/** Every org the user organizes or administers, in membership order. */
export function managedOrgIds(user: CurrentUser | null): string[] {
  return (user?.memberships ?? [])
    .filter((m) => EVENT_MANAGER_ROLES.includes(m.role))
    .map((m) => m.orgId);
}

/**
 * The org an organizer page shows: the one named in the URL (`?org=`, untrusted) if the user manages
 * it, the user's first managed org when the URL names none, and null otherwise. An org the user
 * doesn't manage is refused, never swapped for another one.
 */
export function pickManagedOrgId(user: CurrentUser | null, requested: unknown): string | null {
  const value = Array.isArray(requested) ? requested[0] : requested;
  if (typeof value !== "string" || value === "") return managedOrgId(user);
  return canManageEvents(user, value) ? value : null;
}

// #12 adds requireRole(orgId, roles), which may replace canVolunteerIn and canManageEvents.

/** True when `user` has the VOLUNTEER role in `orgId`. Signed-out visitors (null) never do. */
export function canVolunteerIn(user: CurrentUser | null, orgId: string): boolean {
  return user?.memberships.some((m) => m.orgId === orgId && m.role === "VOLUNTEER") ?? false;
}

/** The ids of the orgs where `user` is a volunteer, in membership order. */
export function volunteerOrgIds(user: CurrentUser | null): string[] {
  return (user?.memberships ?? []).filter((m) => m.role === "VOLUNTEER").map((m) => m.orgId);
}

/** Builds the CurrentUser for a stored user, picking the primary membership for `orgId` and `role`. */
export function toCurrentUser(record: UserRecord): CurrentUser {
  const primary = [...record.memberships].sort(byPrimary)[0];
  return {
    id: record.id,
    name: record.name ?? "Unnamed user",
    memberships: record.memberships.map((m) => ({ orgId: m.orgId, role: m.role })),
    orgId: primary?.orgId ?? null,
    role: primary?.role ?? null,
  };
}

/** Lower ranks first: the primary membership is the highest role, then the lowest org id. */
const ROLE_RANK: Readonly<Record<Role, number>> = { ORG_ADMIN: 0, ORGANIZER: 1, VOLUNTEER: 2 };

function byPrimary(a: Membership, b: Membership): number {
  return (
    ROLE_RANK[a.role] - ROLE_RANK[b.role] || (a.orgId < b.orgId ? -1 : a.orgId > b.orgId ? 1 : 0)
  );
}
