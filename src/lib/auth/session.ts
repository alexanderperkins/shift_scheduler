/**
 * The signed-in user's id from the Auth.js session, or null when signed out.
 * The only module that reads the session, so tests mock it. Auth.js is imported lazily: it can't load under
 * Vitest, and this keeps every module that merely imports getCurrentUser (components, actions) loadable there.
 */
export async function getSessionUserId(): Promise<string | null> {
  const { auth } = await import("@/lib/auth/auth");
  const session = await auth();
  return session?.user?.id ?? null;
}
