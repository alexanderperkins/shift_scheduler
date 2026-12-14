import { getSessionUserId } from "@/lib/auth/session";
import type { CurrentUser } from "@/lib/domain/permissions";
import { getUserRepository } from "@/lib/repositories";

/**
 * The signed-in user, with their memberships read fresh from the database on every call,
 * or null when nobody is signed in or the signed-in user no longer exists.
 * This is identity only: callers must still check the role on the server for every mutation.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const id = await getSessionUserId();
  return id === null ? null : getUserRepository().findCurrentUser(id);
}
