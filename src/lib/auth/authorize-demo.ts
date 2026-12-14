import type { UserRepository } from "@/lib/repositories/user-repository";

export type DemoAuthorizeDeps = { readonly enabled: boolean; readonly users: UserRepository };

/** What demo sign-in hands to Auth.js: only the id (the session key) and the display name. */
export type AuthorizedUser = { readonly id: string; readonly name: string };

/** The Credentials provider's `authorize`: signs in a demo account, or returns null to refuse. */
export async function authorizeDemo(
  credentials: unknown,
  deps: DemoAuthorizeDeps,
): Promise<AuthorizedUser | null> {
  void credentials;
  void deps;
  throw new Error("not implemented");
}
