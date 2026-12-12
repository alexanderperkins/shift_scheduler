#!/usr/bin/env node
// PostToolUse hook: runs `eslint --fix` on the file Claude just edited.
// Exit code 2 sends any errors ESLint could not fix back to Claude so it fixes them.
// ESLint runs through node directly (no npx, no shell), so paths with spaces are passed safely on every OS.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

const LINTABLE = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"]);

/**
 * Whether the hook should lint this path.
 * @param {unknown} filePath
 * @returns {filePath is string}
 */
export function isLintable(filePath) {
  return typeof filePath === "string" && LINTABLE.has(path.extname(filePath).toLowerCase());
}

/**
 * Runs `eslint --fix` on one file.
 * @param {string} filePath
 * @param {string} projectDir
 * @returns {{ ok: boolean, output: string }}
 */
export function lintFile(filePath, projectDir) {
  const eslint = path.join(projectDir, "node_modules", "eslint", "bin", "eslint.js");
  const result = spawnSync(process.execPath, [eslint, "--fix", filePath], {
    cwd: projectDir,
    encoding: "utf8",
  });
  return {
    ok: result.status === 0,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ?? ""}`,
  };
}

/**
 * Handles one PostToolUse payload.
 * @param {{ tool_input?: { file_path?: unknown } }} payload
 * @param {string} projectDir
 * @returns {{ exitCode: number, message: string | null }}
 */
export function handle(payload, projectDir) {
  const filePath = payload?.tool_input?.file_path;
  if (!isLintable(filePath)) return { exitCode: 0, message: null };
  const { ok, output } = lintFile(filePath, projectDir);
  if (ok) return { exitCode: 0, message: null };
  return {
    exitCode: 2,
    message: `ESLint found problems it could not fix in ${filePath}:\n${output}`,
  };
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
    process.stderr.write(`lint-edited-file hook failed: ${error}\n`);
    process.exit(1);
  });
}
/* v8 ignore stop */
