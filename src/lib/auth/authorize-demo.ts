import { parseDemoUserId } from "@/lib/auth/demo-accounts";
import type { UserRepository } from "@/lib/repositories/user-repository";

export type DemoAuthorizeDeps = { readonly enabled: boolean; readonly users: UserRepository };

/** What demo sign-in hands to Auth.js: only the id (the session key) and the display name. */
export type AuthorizedUser = { readonly id: string; readonly name: string };

function userIdField(credentials: unknown): unknown {
  return typeof credentials === "object" && credentials !== null && "userId" in credentials
    ? credentials.userId
    : undefined;
}

/** The Credentials provider's `authorize`: signs in a demo account, or returns null to refuse. */
export async function authorizeDemo(
  credentials: unknown,
  deps: DemoAuthorizeDeps,
): Promise<AuthorizedUser | null> {
  if (!deps.enabled) return null;
  const id = parseDemoUserId(userIdField(credentials));
  if (id === null) return null;
  const user = await deps.users.findCurrentUser(id);
  return user ? { id: user.id, name: user.name } : null;
}
