import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import vitestConfig from "../../vitest.config.mjs";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const workflowPath = ".github/workflows/ci.yml";

const packageJson = JSON.parse(read("package.json")) as {
  scripts: Record<string, string>;
  devDependencies: Record<string, string>;
};

/** The text of one job in the workflow: from its `  <id>:` line up to the next job or the end. */
function jobBlock(workflow: string, id: string): string {
  const jobs = workflow.slice(workflow.indexOf("\njobs:"));
  const start = jobs.search(new RegExp(`^  ${id}:\\s*$`, "m"));
  if (start === -1) return "";
  const rest = jobs.slice(start + 1);
  const next = rest.search(/^ {2}[\w-]+:\s*$/m);
  return next === -1 ? rest : rest.slice(0, next);
}

describe("package scripts used by CI", () => {
  it("has a typecheck script that generates Next route types, then runs tsc without emitting", () => {
    // `next typegen` writes the global route types (LayoutProps, PageProps) into .next/,
    // which a fresh CI checkout doesn't have.
    expect(packageJson.scripts.typecheck).toBe("next typegen && tsc --noEmit");
  });

  it("has format and format:check scripts backed by Prettier", () => {
    expect(packageJson.devDependencies.prettier).toBeDefined();
    expect(packageJson.scripts.format).toBe("prettier --write .");
    expect(packageJson.scripts["format:check"]).toBe("prettier --check .");
  });

  it("has a Prettier config and keeps markdown out of formatting", () => {
    expect(existsSync(path.join(root, ".prettierrc.json"))).toBe(true);
    const ignore = read(".prettierignore").split(/\r?\n/);
    expect(ignore).toContain("*.md");
    expect(ignore).toContain("prisma/migrations");
    expect(ignore).toContain("src/generated");
  });

  it("has a build:vercel script that runs the Vercel build script", () => {
    expect(packageJson.scripts["build:vercel"]).toBe("node scripts/vercel-build.mjs");
  });

  it("pins the Node major version for CI in .nvmrc", () => {
    expect(read(".nvmrc").trim()).toBe("24");
  });
});

describe("coverage threshold", () => {
  it("fails the coverage run below 70% on every metric", () => {
    const coverage = vitestConfig.test?.coverage as { thresholds?: Record<string, number> };
    for (const metric of ["statements", "branches", "functions", "lines"]) {
      expect(coverage.thresholds?.[metric]).toBeGreaterThanOrEqual(70);
    }
  });
});

describe("CI workflow", () => {
  const workflow = existsSync(path.join(root, workflowPath)) ? read(workflowPath) : "";

  it("runs on every pull request and on pushes to main", () => {
    expect(workflow).toMatch(/^on:\s*$/m);
    expect(workflow).toMatch(/^ {2}pull_request:\s*$/m);
    expect(workflow).toMatch(/^ {2}push:\s*\n {4}branches: \[main\]\s*$/m);
  });

  it("only reads repository contents", () => {
    expect(workflow).toMatch(/^permissions:\s*\n {2}contents: read\s*$/m);
  });

  it("runs ESLint and the Prettier check in the lint job", () => {
    const job = jobBlock(workflow, "lint");
    expect(job).toContain("npm ci");
    expect(job).toContain("npm run lint");
    expect(job).toContain("npm run format:check");
  });

  it("runs tsc --noEmit in the typecheck job", () => {
    const job = jobBlock(workflow, "typecheck");
    expect(job).toContain("npm ci");
    expect(job).toContain("npm run typecheck");
  });

  it("runs the tests with coverage and uploads the report in the test job", () => {
    const job = jobBlock(workflow, "test");
    expect(job).toContain("npm ci");
    expect(job).toContain("npm run test:coverage");
    expect(job).toContain("actions/upload-artifact@v4");
  });

  it("fails the audit job on high or critical advisories", () => {
    expect(jobBlock(workflow, "audit")).toContain("npm audit --audit-level=high");
  });

  it("installs Chromium and runs the Playwright tests in the e2e job", () => {
    const job = jobBlock(workflow, "e2e");
    expect(job).toContain("node-version-file: .nvmrc");
    expect(job).toContain("npm ci");
    const install = job.search(/npx playwright install (--with-deps )?chromium/);
    expect(install).toBeGreaterThan(-1);
    const run = job.indexOf("npm run test:e2e");
    expect(run).toBeGreaterThan(install);
  });

  it("uses the Node version from .nvmrc", () => {
    for (const id of ["lint", "typecheck", "test", "audit"]) {
      expect(jobBlock(workflow, id)).toContain("node-version-file: .nvmrc");
    }
  });

  it("needs no database or secrets", () => {
    expect(workflow).not.toContain("DATABASE_URL");
    expect(workflow).not.toContain("secrets.");
  });
});
