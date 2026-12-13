import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  handle as handleLint,
  isLintable,
  lintFile,
} from "../../.claude/hooks/lint-edited-file.mjs";
import { decide, handle as handleStop, runTests } from "../../.claude/hooks/run-tests-on-stop.mjs";

const projectDir = path.resolve(__dirname, "../..");

describe("lint-edited-file hook", () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });
  // ESLint only lints files inside the project, so the temp folder lives under src/.
  const tempFile = (name: string, content: string) => {
    dir = mkdtempSync(path.join(projectDir, "src", "hook-test-"));
    const file = path.join(dir, name);
    writeFileSync(file, content);
    return file;
  };

  it("lints JS and TS files only", () => {
    expect(isLintable("src/a.ts")).toBe(true);
    expect(isLintable("src/B.TSX")).toBe(true);
    expect(isLintable("scripts/x.mjs")).toBe(true);
    expect(isLintable("README.md")).toBe(false);
    expect(isLintable("prisma/schema.prisma")).toBe(false);
    expect(isLintable(undefined)).toBe(false);
  });

  it("fixes what ESLint can fix, such as let to const", () => {
    const file = tempFile("demo.ts", "let x = 1;\nexport const y = x;\n");
    expect(lintFile(file, projectDir).ok).toBe(true);
    expect(readFileSync(file, "utf8")).toContain("const x = 1;");
  }, 30_000);

  it("reports errors it cannot fix, even for a path with spaces", () => {
    const file = tempFile("has space.ts", "export function f(x: any) {\n  return x;\n}\n");
    const result = lintFile(file, projectDir);
    expect(result.ok).toBe(false);
    expect(result.output).toMatch(/no-explicit-any/);
  }, 30_000);

  it("turns a PostToolUse payload into an exit code for Claude", () => {
    const bad = tempFile("bad.ts", "export const f = (x: any) => x;\n");
    const blocked = handleLint({ tool_input: { file_path: bad } }, projectDir);
    expect(blocked.exitCode).toBe(2);
    expect(blocked.message).toMatch(/ESLint found problems it could not fix/);
    expect(handleLint({ tool_input: { file_path: "README.md" } }, projectDir)).toEqual({
      exitCode: 0,
      message: null,
    });
  }, 30_000);
});

describe("run-tests-on-stop hook", () => {
  it("lets Claude stop when the tests pass", () => {
    expect(decide({ stopHookActive: false, passed: true, output: "ok" })).toEqual({
      exitCode: 0,
      message: null,
    });
  });

  it("keeps Claude working and shows the failures when tests fail", () => {
    const result = decide({
      stopHookActive: false,
      passed: false,
      output: "FAIL tests/unit/x.test.ts",
    });
    expect(result.exitCode).toBe(2);
    expect(result.message).toMatch(/npm test failed[\s\S]*FAIL tests\/unit\/x\.test\.ts/);
  });

  it("does not block a second time, so Claude can't loop", () => {
    expect(decide({ stopHookActive: true, passed: false, output: "FAIL" }).exitCode).toBe(0);
  });

  it("runs the test command and reports whether it passed", () => {
    expect(runTests(projectDir, [process.execPath, ["-e", "process.exit(0)"]]).passed).toBe(true);
    const failed = runTests(projectDir, [
      process.execPath,
      ["-e", "console.log('1 failed'); process.exit(1)"],
    ]);
    expect(failed).toEqual({ passed: false, output: "1 failed\n" });
  });

  it("turns a Stop payload into an exit code for Claude", () => {
    const failing = () => ({ passed: false, output: "FAIL" });
    expect(handleStop({ stop_hook_active: false }, projectDir, failing).exitCode).toBe(2);
    expect(handleStop({ stop_hook_active: true }, projectDir, failing).exitCode).toBe(0);
  });

  it("shows only the last 60 lines of output", () => {
    const output = Array.from({ length: 100 }, (_, i) => `line ${i + 1}`).join("\n");
    const message = decide({ stopHookActive: false, passed: false, output }).message ?? "";
    expect(message).toContain("line 100");
    expect(message).toContain("line 41");
    expect(message).not.toContain("line 40\n");
  });
});
