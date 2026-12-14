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

/** Builds the CurrentUser for a stored user, picking the primary membership for `orgId` and `role`. */
export function toCurrentUser(record: UserRecord): CurrentUser {
  void record;
  throw new Error("not implemented");
}
