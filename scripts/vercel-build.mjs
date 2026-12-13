#!/usr/bin/env node
// Vercel build command (`npm run build:vercel`, set in the Vercel project settings).
// Production deploys apply pending migrations to the Neon production branch before building;
// preview and development builds only build, so a pull request can never migrate production.
// `prisma migrate deploy` connects with DIRECT_URL (see prisma.config.ts), set only for Production.
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/**
 * The commands to run for a build, in order.
 * @param {Record<string, string | undefined>} env
 * @returns {string[][]}
 */
export function buildSteps(env) {
  const build = ["next", "build"];
  return env.VERCEL_ENV === "production" ? [["prisma", "migrate", "deploy"], build] : [build];
}

/**
 * Runs the steps in order and stops at the first failure.
 * @param {string[][]} steps
 * @param {(step: string[]) => number} run returns the step's exit code
 * @returns {number} 0 when every step succeeds, otherwise the failing step's exit code
 */
export function runSteps(steps, run) {
  for (const step of steps) {
    const code = run(step);
    if (code !== 0) return code;
  }
  return 0;
}

/* v8 ignore start -- process entry point, run by Vercel */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Run through npx so the project's local prisma and next binaries are used.
  const run = ([cmd, ...args]) => {
    console.log(`> ${cmd} ${args.join(" ")}`);
    const result = spawnSync("npx", ["--no-install", cmd, ...args], {
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    return result.status ?? 1;
  };
  process.exit(runSteps(buildSteps(process.env), run));
}
/* v8 ignore stop */
