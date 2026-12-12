#!/usr/bin/env node
// Stop hook: runs the test suite when Claude finishes a turn.
// If tests fail, exit code 2 keeps Claude working and shows it the failures.
// stop_hook_active is true when Claude is already continuing because of this hook; then we
// let Claude stop, so a test it cannot fix never traps it in a loop.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Runs the test command (default `npm test --silent`) in the project.
 * @param {string} projectDir
 * @param {[string, string[]]} [command]
 * @returns {{ passed: boolean, output: string }}
 */
export function runTests(projectDir, [cmd, args] = ["npm", ["test", "--silent"]]) {
  // On Windows a bare name like `npm` is npm.cmd, which only runs through a shell. The command line
  // is fixed (no user input), so it is passed as one string. An absolute path such as
  // process.execPath ("C:\Program Files\...") runs directly, so spaces in it are not split.
  const options = { cwd: projectDir, encoding: /** @type {const} */ ("utf8") };
  const result =
    process.platform === "win32" && !path.isAbsolute(cmd)
      ? spawnSync([cmd, ...args].join(" "), { ...options, shell: true })
      : spawnSync(cmd, args, options);
  return { passed: result.status === 0, output: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

/**
 * Decides the hook's exit code and message.
 * @param {{ stopHookActive: boolean, passed: boolean, output: string }} input
 * @returns {{ exitCode: number, message: string | null }}
 */
export function decide({ stopHookActive, passed, output }) {
  if (passed) return { exitCode: 0, message: null };
  const tail = output.trim().split("\n").slice(-60).join("\n");
  return {
    exitCode: stopHookActive ? 0 : 2,
    message: `npm test failed. Fix the failing tests before finishing:\n${tail}\n`,
  };
}

/**
 * Handles one Stop payload.
 * @param {{ stop_hook_active?: unknown }} payload
 * @param {string} projectDir
 * @param {(dir: string) => { passed: boolean, output: string }} [run]
 * @returns {{ exitCode: number, message: string | null }}
 */
export function handle(payload, projectDir, run = runTests) {
  const { passed, output } = run(projectDir);
  return decide({ stopHookActive: Boolean(payload?.stop_hook_active), passed, output });
}

/* v8 ignore start -- stdin/stdout entry point, run as a process by the hook tests and by hand */
async function main() {
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  const payload = JSON.parse(data || "{}");
  const { exitCode, message } = handle(
    payload,
    process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd(),
  );
  if (message) process.stderr.write(message);
  process.exit(exitCode);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`run-tests-on-stop hook failed: ${error}\n`);
    process.exit(1);
  });
}
/* v8 ignore stop */
