#!/usr/bin/env node
// PreToolUse hook: blocks Claude from editing .env files and migrations that are already on main.
// Reads the hook payload as JSON on stdin. Exit code 2 blocks the tool call and shows stderr to Claude.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

const MIGRATIONS_DIR = "prisma/migrations";

/**
 * Turns a tool's file path into a repo-relative path with forward slashes.
 * @param {string} filePath
 * @param {string} projectDir
 * @returns {string}
 */
export function toRepoPath(filePath, projectDir) {
  const absolute = path.resolve(projectDir, filePath);
  return path.relative(projectDir, absolute).split(path.sep).join("/").replaceAll("\\", "/");
}

/**
 * Decides whether an edit to a repo-relative path must be blocked.
 * @param {string} repoPath path relative to the repo root, using "/" separators
 * @param {readonly string[]} mergedMigrations migration folder names already on main
 * @returns {string | null} the reason to block, or null to allow
 */
export function findBlockReason(repoPath, mergedMigrations) {
  const base = repoPath.split("/").pop() ?? "";
  if (/^\.env(\..*)?$/i.test(base) && base.toLowerCase() !== ".env.example") {
    return `${repoPath} is an environment file. Never edit or commit .env files; ask the user to change it.`;
  }
  // Compare case-insensitively: on Windows and macOS, Prisma/Migrations/... is the same folder.
  const prefix = `${MIGRATIONS_DIR}/`;
  const lower = repoPath.toLowerCase();
  if (lower.startsWith(prefix)) {
    const rest = repoPath.slice(prefix.length);
    const folder = rest.split("/")[0].toLowerCase();
    if (rest.includes("/") && mergedMigrations.some((name) => name.toLowerCase() === folder)) {
      return `${repoPath} belongs to migration ${folder}, which is already on main. Add a new migration instead (npm run db:migrate -- --name x).`;
    }
  }
  return null;
}

/**
 * Lists migration folder names on main (origin/main first, then local main).
 * If neither ref exists, falls back to the migrations committed on HEAD, so a missing main
 * never silently unblocks every migration, and reports which ref it used.
 * @param {string} projectDir
 * @returns {{ ref: string | null, migrations: string[] }}
 */
export function listMergedMigrations(projectDir) {
  for (const ref of ["origin/main", "main", "HEAD"]) {
    try {
      const out = execFileSync(
        "git",
        ["ls-tree", "-d", "--name-only", `${ref}:${MIGRATIONS_DIR}`],
        {
          cwd: projectDir,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        },
      );
      return {
        ref,
        migrations: out
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      };
    } catch {
      // try the next ref
    }
  }
  return { ref: null, migrations: [] };
}

/**
 * Pulls every file path out of a PreToolUse payload.
 * @param {unknown} payload
 * @returns {string[]}
 */
export function extractFilePaths(payload) {
  if (typeof payload !== "object" || payload === null) return [];
  const input = /** @type {{ tool_input?: unknown }} */ (payload).tool_input;
  if (typeof input !== "object" || input === null) return [];
  const record = /** @type {Record<string, unknown>} */ (input);
  return ["file_path", "notebook_path"]
    .map((key) => record[key])
    .filter((value) => typeof value === "string" && value.length > 0);
}

/**
 * Decides what the hook does with one PreToolUse payload.
 * @param {unknown} payload
 * @param {string} projectDir
 * @param {(dir: string) => { ref: string | null, migrations: string[] }} [list]
 * @returns {{ block: string | null, warning: string | null }}
 */
export function evaluate(payload, projectDir, list = listMergedMigrations) {
  const filePaths = extractFilePaths(payload);
  if (filePaths.length === 0) return { block: null, warning: null };

  const { ref, migrations } = list(projectDir);
  const warning =
    ref === "origin/main" || ref === "main"
      ? null
      : `guard-protected-files: no main branch found, so it is protecting ${
          ref ? "the migrations committed on HEAD" : "no migrations"
        } instead. Run \`git fetch origin main\`.`;
  for (const filePath of filePaths) {
    const reason = findBlockReason(toRepoPath(filePath, projectDir), migrations);
    if (reason)
      return { block: `Blocked by .claude/hooks/guard-protected-files.mjs: ${reason}`, warning };
  }
  return { block: null, warning };
}

/* v8 ignore start -- stdin/stdout entry point, run as a process by the hook tests and by hand */
async function main() {
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  const payload = JSON.parse(data || "{}");
  const projectDir = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
  const { block, warning } = evaluate(payload, projectDir);
  if (block) {
    process.stderr.write(`${block}\n`);
    process.exit(2);
  }
  // A systemMessage is shown to the user without blocking the edit.
  if (warning) process.stdout.write(JSON.stringify({ systemMessage: warning }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`guard-protected-files hook failed: ${error}\n`);
    process.exit(1);
  });
}
/* v8 ignore stop */
