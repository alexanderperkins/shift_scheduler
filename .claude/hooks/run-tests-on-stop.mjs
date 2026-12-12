#!/usr/bin/env node
// Stop hook: runs the test suite when Claude finishes a turn.
// If tests fail, exit code 2 keeps Claude working and shows it the failures.
// stop_hook_active is true when Claude is already continuing because of this hook; then we
// let Claude stop, so a test it cannot fix never traps it in a loop.
import { spawnSync } from "node:child_process";

let data = "";
for await (const chunk of process.stdin) data += chunk;
const payload = JSON.parse(data || "{}");
const projectDir = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();

const result = spawnSync("npm", ["test", "--silent"], {
  cwd: projectDir,
  encoding: "utf8",
  shell: process.platform === "win32",
});

if (result.status !== 0) {
  const output = `${result.stdout}${result.stderr}`.trim().split("\n").slice(-60).join("\n");
  process.stderr.write(`npm test failed. Fix the failing tests before finishing:\n${output}\n`);
  process.exit(payload.stop_hook_active ? 0 : 2);
}
