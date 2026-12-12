import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  evaluate,
  extractFilePaths,
  findBlockReason,
  listMergedMigrations,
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

  it("blocks a merged migration even when the path uses different letter case", () => {
    expect(findBlockReason("Prisma/Migrations/20261210200000_INIT/migration.sql", merged)).toMatch(
      /already on main/,
    );
  });

  it("allows a new migration that is not on main yet", () => {
    expect(
      findBlockReason("prisma/migrations/20261212000000_add_hours/migration.sql", merged),
    ).toBeNull();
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

describe("listMergedMigrations", () => {
  const withRepo = (setup: (git: (...args: string[]) => void, dir: string) => void) => {
    const dir = mkdtempSync(path.join(tmpdir(), "guard-repo-"));
    const git = (...args: string[]) => {
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], {
        cwd: dir,
        stdio: "pipe",
      });
    };
    try {
      git("init", "-q", "-b", "work");
      setup(git, dir);
      return listMergedMigrations(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const commitMigration = (git: (...args: string[]) => void, dir: string, name: string) => {
    mkdirSync(path.join(dir, "prisma", "migrations", name), { recursive: true });
    writeFileSync(path.join(dir, "prisma", "migrations", name, "migration.sql"), "-- sql\n");
    git("add", ".");
    git("commit", "-q", "--no-verify", "-m", name);
  };

  it("reads the migrations on local main when there is no origin/main", () => {
    const result = withRepo((git, dir) => {
      commitMigration(git, dir, "001_init");
      git("branch", "main");
      commitMigration(git, dir, "002_new");
    });
    expect(result).toEqual({ ref: "main", migrations: ["001_init"] });
  });

  it("falls back to HEAD instead of protecting nothing when main is missing", () => {
    const result = withRepo((git, dir) => commitMigration(git, dir, "001_init"));
    expect(result).toEqual({ ref: "HEAD", migrations: ["001_init"] });
  });

  it("reports no ref when the repo has no commits", () => {
    expect(withRepo(() => {})).toEqual({ ref: null, migrations: [] });
  });
});

describe("evaluate", () => {
  const onMain = () => ({ ref: "main", migrations: merged });

  it("blocks with the hook's name and the reason", () => {
    const result = evaluate({ tool_input: { file_path: ".env" } }, "/repo", onMain);
    expect(result.block).toMatch(
      /^Blocked by \.claude\/hooks\/guard-protected-files\.mjs: .*environment file/,
    );
  });

  it("allows an ordinary file without a warning", () => {
    expect(evaluate({ tool_input: { file_path: "src/a.ts" } }, "/repo", onMain)).toEqual({
      block: null,
      warning: null,
    });
  });

  it("warns when it had to fall back from main", () => {
    const result = evaluate({ tool_input: { file_path: "src/a.ts" } }, "/repo", () => ({
      ref: "HEAD",
      migrations: [],
    }));
    expect(result.block).toBeNull();
    expect(result.warning).toMatch(/no main branch found/);
  });

  it("does nothing for tools without a file path", () => {
    expect(evaluate({ tool_input: { command: "ls" } }, "/repo", onMain)).toEqual({
      block: null,
      warning: null,
    });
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
