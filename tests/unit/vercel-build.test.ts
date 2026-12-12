import { describe, expect, it } from "vitest";
import { buildSteps, runSteps } from "../../scripts/vercel-build.mjs";

const migrate = ["prisma", "migrate", "deploy"];
const build = ["next", "build"];

describe("buildSteps", () => {
  it("applies migrations before building in production", () => {
    expect(buildSteps({ VERCEL_ENV: "production" })).toEqual([migrate, build]);
  });

  it("only builds for preview deploys, so a PR never migrates the production database", () => {
    expect(buildSteps({ VERCEL_ENV: "preview" })).toEqual([build]);
  });

  it("only builds in development and outside Vercel", () => {
    expect(buildSteps({ VERCEL_ENV: "development" })).toEqual([build]);
    expect(buildSteps({})).toEqual([build]);
  });
});

describe("runSteps", () => {
  it("runs every step in order and returns 0 when all succeed", () => {
    const ran: string[][] = [];
    const code = runSteps([migrate, build], (step: string[]) => {
      ran.push(step);
      return 0;
    });
    expect(code).toBe(0);
    expect(ran).toEqual([migrate, build]);
  });

  it("stops at the first failing step and returns its exit code, so a failed migration blocks the build", () => {
    const ran: string[][] = [];
    const code = runSteps([migrate, build], (step: string[]) => {
      ran.push(step);
      return 3;
    });
    expect(code).toBe(3);
    expect(ran).toEqual([migrate]);
  });
});
