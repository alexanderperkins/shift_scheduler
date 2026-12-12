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
  const prefix = `${MIGRATIONS_DIR}/`;
  if (repoPath.startsWith(prefix)) {
    const folder = repoPath.slice(prefix.length).split("/")[0];
    if (repoPath.slice(prefix.length).includes("/") && mergedMigrations.includes(folder)) {
      return `${repoPath} belongs to migration ${folder}, which is already on main. Add a new migration instead (npm run db:migrate -- --name x).`;
    }
  }
  return null;
}

/**
 * Lists migration folder names on main (origin/main first, then local main).
 * @param {string} projectDir
 * @returns {string[]}
 */
export function listMergedMigrations(projectDir) {
  for (const ref of ["origin/main", "main"]) {
    try {
      const out = execFileSync("git", ["ls-tree", "-d", "--name-only", `${ref}:${MIGRATIONS_DIR}`], {
        cwd: projectDir,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
      return out.split("\n").map((line) => line.trim()).filter(Boolean);
    } catch {
      // try the next ref
    }
  }
  return [];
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

async function readStdin() {
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  return data;
}

async function main() {
  const payload = JSON.parse((await readStdin()) || "{}");
  const projectDir = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
  const filePaths = extractFilePaths(payload);
  if (filePaths.length === 0) return;

  const merged = listMergedMigrations(projectDir);
  for (const filePath of filePaths) {
    const reason = findBlockReason(toRepoPath(filePath, projectDir), merged);
    if (reason) {
      process.stderr.write(`Blocked by .claude/hooks/guard-protected-files.mjs: ${reason}\n`);
      process.exit(2);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`guard-protected-files hook failed: ${error}\n`);
    process.exit(1);
  });
}
