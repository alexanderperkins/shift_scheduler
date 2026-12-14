import type { Session, User } from "next-auth";
import type { JWT } from "next-auth/jwt";

/** Auth.js `jwt` callback: on sign-in the token keeps only the user id (`sub`) and name. */
export function jwtCallback({ token, user }: { token: JWT; user?: User }): JWT {
  void token;
  void user;
  throw new Error("not implemented");
}

/** Auth.js `session` callback: the client sees only the user's id and name. */
export function sessionCallback({ session, token }: { session: Session; token: JWT }): Session {
  void session;
  void token;
  throw new Error("not implemented");
}
