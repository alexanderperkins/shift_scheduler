/** The signed-in user's id from the Auth.js session, or null when signed out. Tests mock this module. */
export async function getSessionUserId(): Promise<string | null> {
  throw new Error("not implemented");
}
