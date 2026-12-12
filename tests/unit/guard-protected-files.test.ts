import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  extractFilePaths,
  findBlockReason,
  toRepoPath,
} from "../../.claude/hooks/guard-protected-files.mjs";

const merged = ["20261210200000_init"];
const hookPath = path.resolve(__dirname, "../../.claude/hooks/guard-protected-files.mjs");

describe("findBlockReason", () => {
  it.each([".env", ".env.local", ".env.production", "config/.env.test", ".ENV"])(
    "blocks the environment file %s",
    (file) => {
      expect(findBlockReason(file, merged)).toMatch(/environment file/);
    },
  );

  it("allows the committed .env.example template", () => {
    expect(findBlockReason(".env.example", merged)).toBeNull();
  });

  it("allows files that only contain env in their name", () => {
    expect(findBlockReason("src/lib/env.ts", merged)).toBeNull();
    expect(findBlockReason("docs/.envrc-notes.md", merged)).toBeNull();
  });

  it("blocks a migration that is already on main", () => {
    expect(findBlockReason("prisma/migrations/20261210200000_init/migration.sql", merged)).toMatch(
      /already on main/,
    );
  });

  it("allows a new migration that is not on main yet", () => {
    expect(findBlockReason("prisma/migrations/20261212000000_add_hours/migration.sql", merged)).toBeNull();
  });

  it("allows ordinary source files and the schema", () => {
    expect(findBlockReason("src/lib/domain/signup.ts", merged)).toBeNull();
    expect(findBlockReason("prisma/schema.prisma", merged)).toBeNull();
  });
});

describe("toRepoPath", () => {
  it("makes an absolute path relative to the project", () => {
    const root = path.resolve("/repo");
    expect(toRepoPath(path.join(root, "prisma", "migrations", "x", "migration.sql"), root)).toBe(
      "prisma/migrations/x/migration.sql",
    );
  });

  it("keeps a relative path relative", () => {
    expect(toRepoPath(".env", path.resolve("/repo"))).toBe(".env");
  });
});

describe("extractFilePaths", () => {
  it("reads file_path and notebook_path from the tool input", () => {
    expect(extractFilePaths({ tool_input: { file_path: "a.ts" } })).toEqual(["a.ts"]);
    expect(extractFilePaths({ tool_input: { notebook_path: "n.ipynb" } })).toEqual(["n.ipynb"]);
  });

  it("returns nothing for payloads without a path", () => {
    expect(extractFilePaths({ tool_input: { command: "ls" } })).toEqual([]);
    expect(extractFilePaths(null)).toEqual([]);
  });
});

describe("guard hook process", () => {
  const run = (filePath: string) => {
    try {
      execFileSync("node", [hookPath], {
        input: JSON.stringify({ tool_name: "Edit", tool_input: { file_path: filePath } }),
        cwd: path.resolve(__dirname, "../.."),
        env: { ...process.env, CLAUDE_PROJECT_DIR: path.resolve(__dirname, "../..") },
        stdio: ["pipe", "pipe", "pipe"],
      });
      return { code: 0, stderr: "" };
    } catch (error) {
      const failure = error as { status: number; stderr: Buffer };
      return { code: failure.status, stderr: failure.stderr.toString() };
    }
  };

  it("exits 2 with a reason when Claude tries to edit .env", () => {
    const result = run(".env");
    expect(result.code).toBe(2);
    expect(result.stderr).toMatch(/environment file/);
  });

  it("exits 0 for a normal source file", () => {
    expect(run("src/app/page.tsx").code).toBe(0);
  });
});
