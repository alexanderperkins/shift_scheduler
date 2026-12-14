import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import { isDemoLoginEnabled, isGitHubLoginEnabled } from "@/lib/auth/auth-env";
import { authorizeDemo } from "@/lib/auth/authorize-demo";
import { jwtCallback, sessionCallback } from "@/lib/auth/callbacks";
import { getPrismaClient } from "@/lib/db/prisma";
import { getUserRepository } from "@/lib/repositories";

type Provider = NextAuthConfig["providers"][number];

/** GitHub when its OAuth app and a database are configured; one-click demo accounts when AUTH_DEMO_LOGIN=true. */
function providers(): Provider[] {
  const list: Provider[] = [];
  if (isGitHubLoginEnabled(process.env)) list.push(GitHub);
  if (isDemoLoginEnabled(process.env)) {
    list.push(
      Credentials({
        id: "demo",
        name: "Demo account",
        credentials: { userId: {} },
        authorize: (credentials) =>
          authorizeDemo(credentials, { enabled: true, users: getUserRepository() }),
      }),
    );
  }
  return list;
}

/**
 * Auth.js setup, read once when the server starts. Sessions are JWTs holding only the user id and name; the
 * Prisma adapter (only with a database) stores GitHub users and accounts. AUTH_SECRET and the GitHub keys come
 * from the environment (Auth.js reads AUTH_* itself). Not the lazy `NextAuth(() => config)` form: with it,
 * `auth(middleware)` returns a Promise, which Next 16 rejects as the proxy export.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: process.env.DATABASE_URL ? PrismaAdapter(getPrismaClient()) : undefined,
  providers: providers(),
  session: { strategy: "jwt" },
  pages: { signIn: "/signin" },
  callbacks: { jwt: jwtCallback, session: sessionCallback },
});
