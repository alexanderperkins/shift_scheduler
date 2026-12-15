import { getCurrentUser } from "@/lib/auth/current-user";
import type { CurrentUser, Role } from "@/lib/domain/permissions";

/** Thrown when the user may not act in an org. The message stays generic so it reveals nothing. */
export class ForbiddenError extends Error {
  readonly status = 403;

  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/**
 * Returns the signed-in user when they hold one of `roles` in `orgId`, and throws a ForbiddenError
 * (status 403) when they are signed out, not a member of that org, or have another role there.
 * Only the membership for `orgId` counts, never the user's primary role.
 *
 * `loadUser` defaults to getCurrentUser(); services that already hold the user (injected for tests)
 * pass it in, so the same check runs on the same user.
 */
export async function requireRole(
  orgId: string,
  roles: readonly Role[],
  loadUser: () => Promise<CurrentUser | null> = getCurrentUser,
): Promise<CurrentUser> {
  const user = await loadUser();
  const membership = user?.memberships.find((m) => m.orgId === orgId);
  if (!user || !membership || !roles.includes(membership.role)) throw new ForbiddenError();
  return user;
}
