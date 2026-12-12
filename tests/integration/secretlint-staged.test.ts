import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listStagedFiles, scanStaged } from "../../scripts/secretlint-staged.mjs";

const projectDir = path.resolve(__dirname, "../..");
const cliPath = path.join(projectDir, "node_modules", "secretlint", "bin", "secretlint.js");
// A fake Stripe live key, assembled at runtime so this file itself doesn't trip the scanners.
const fakeKey = ["sk", "live", "51HcqLpQ2xYvZ8rT4mNbK7wE9sD3fG6hJ1kL0pO5uI"].join("_");

let repo: string;
const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, stdio: "pipe" });
const scan = () => scanStaged({ repoDir: repo, cliPath, log: () => {} });

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), "secretlint-repo-"));
  git("init", "-q");
  copyFileSync(path.join(projectDir, ".secretlintrc.json"), path.join(repo, ".secretlintrc.json"));
  copyFileSync(path.join(projectDir, ".secretlintignore"), path.join(repo, ".secretlintignore"));
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe("scanStaged", () => {
  it("passes when nothing is staged", () => {
    expect(listStagedFiles(repo)).toEqual([]);
    expect(scan()).toBe(0);
  });

  it("passes when the staged files contain no secret", () => {
    writeFileSync(path.join(repo, "clean.ts"), "export const answer = 42;\n");
    git("add", "clean.ts");
    expect(scan()).toBe(0);
  });

  it("blocks a staged file that contains a secret", () => {
    writeFileSync(path.join(repo, "leak.ts"), `export const key = "${fakeKey}";\n`);
    git("add", "leak.ts");
    expect(scan()).toBe(1);
  });

  it("blocks a staged secret even after the file on disk was cleaned", () => {
    const file = path.join(repo, "leak.ts");
    writeFileSync(file, `export const key = "${fakeKey}";\n`);
    git("add", "leak.ts");
    writeFileSync(file, "export const key = process.env.STRIPE_KEY;\n");
    expect(scan()).toBe(1);
  });

  it("passes when only the unstaged copy on disk contains a secret", () => {
    const file = path.join(repo, "config.ts");
    writeFileSync(file, "export const key = process.env.STRIPE_KEY;\n");
    git("add", "config.ts");
    writeFileSync(file, `export const key = "${fakeKey}";\n`);
    expect(scan()).toBe(0);
  });

  it("scans staged files in subfolders and with spaces in their names", () => {
    execFileSync("git", ["-C", repo, "config", "core.quotepath", "off"]);
    const dir = path.join(repo, "src", "my folder");
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "leak file.ts"), `export const key = "${fakeKey}";\n`);
    git("add", ".");
    expect(scan()).toBe(1);
  });

  it("respects .secretlintignore", () => {
    writeFileSync(path.join(repo, "package-lock.json"), `{"key": "${fakeKey}"}\n`);
    git("add", "package-lock.json");
    expect(scan()).toBe(0);
  });

  it("blocks the commit when secretlint is missing", () => {
    writeFileSync(path.join(repo, "clean.ts"), "export const answer = 42;\n");
    git("add", "clean.ts");
    expect(
      scanStaged({ repoDir: repo, cliPath: path.join(repo, "missing.js"), log: () => {} }),
    ).toBe(1);
  });
});
