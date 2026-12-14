/** The environment variables the auth flags read. `process.env` fits. */
export type AuthEnv = Readonly<Record<string, string | undefined>>;

/** True when the one-click demo sign-in is turned on (AUTH_DEMO_LOGIN is exactly "true"). */
export function isDemoLoginEnabled(env: AuthEnv): boolean {
  return env.AUTH_DEMO_LOGIN === "true";
}

/** True when GitHub sign-in can work: the OAuth app's id and secret, and a database for the adapter. */
export function isGitHubLoginEnabled(env: AuthEnv): boolean {
  return Boolean(env.AUTH_GITHUB_ID && env.AUTH_GITHUB_SECRET && env.DATABASE_URL);
}
