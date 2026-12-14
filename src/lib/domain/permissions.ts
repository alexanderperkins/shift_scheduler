/** A user's role in one org. Mirrors the `Role` enum in prisma/schema.prisma. */
export type Role = "ORG_ADMIN" | "ORGANIZER" | "VOLUNTEER";

export type Membership = { readonly orgId: string; readonly role: Role };

/** The signed-in user, with their role in each org they belong to. */
export type CurrentUser = {
  readonly id: string;
  readonly name: string;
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

/** True when `user` has the VOLUNTEER role in `orgId`. Signed-out visitors (null) never do. */
export function canVolunteerIn(user: CurrentUser | null, orgId: string): boolean {
  throw new Error(`not implemented: canVolunteerIn(${user?.id}, ${orgId})`);
}

/** The ids of the orgs where `user` is a volunteer, in membership order. */
export function volunteerOrgIds(user: CurrentUser | null): string[] {
  throw new Error(`not implemented: volunteerOrgIds(${user?.id})`);
}
