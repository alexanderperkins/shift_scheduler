#!/usr/bin/env node
// PostToolUse hook: runs `eslint --fix` on the file Claude just edited.
// Exit code 2 sends any errors ESLint could not fix back to Claude so it fixes them.
import { spawnSync } from "node:child_process";
import path from "node:path";

const LINTABLE = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"]);

let data = "";
for await (const chunk of process.stdin) data += chunk;
const payload = JSON.parse(data || "{}");
const filePath = payload?.tool_input?.file_path;

if (typeof filePath === "string" && LINTABLE.has(path.extname(filePath).toLowerCase())) {
  const projectDir = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
  const result = spawnSync("npx", ["--no-install", "eslint", "--fix", filePath], {
    cwd: projectDir,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    process.stderr.write(`ESLint found problems it could not fix in ${filePath}:\n${result.stdout}${result.stderr}`);
    process.exit(2);
  }
}
