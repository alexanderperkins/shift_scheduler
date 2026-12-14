import type { Session, User } from "next-auth";
import type { JWT } from "next-auth/jwt";

/**
 * Auth.js `jwt` callback. On sign-in (`user` present) the token keeps only the user id (`sub`) and name:
 * no email, picture or roles. Roles are read from Membership on every request instead.
 */
export function jwtCallback({ token, user }: { token: JWT; user?: User }): JWT {
  if (!user?.id) return token;
  return { sub: user.id, name: user.name ?? null };
}

/** Auth.js `session` callback: the client sees only the user's id and name. */
export function sessionCallback({ session, token }: { session: Session; token: JWT }): Session {
  if (!token.sub) return { expires: session.expires };
  return { expires: session.expires, user: { id: token.sub, name: token.name ?? null } };
}
