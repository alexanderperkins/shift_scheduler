import { describe, expect, it } from "vitest";
import { isDemoLoginEnabled, isGitHubLoginEnabled } from "@/lib/auth/auth-env";

describe("isDemoLoginEnabled", () => {
  it("turns demo sign-in on when AUTH_DEMO_LOGIN is exactly true", () => {
    expect(isDemoLoginEnabled({ AUTH_DEMO_LOGIN: "true" })).toBe(true);
  });

  it.each([undefined, "", "TRUE", "1", "yes", "false"])(
    "keeps demo sign-in off when AUTH_DEMO_LOGIN is %s",
    (value) => {
      expect(isDemoLoginEnabled({ AUTH_DEMO_LOGIN: value })).toBe(false);
    },
  );
});

describe("isGitHubLoginEnabled", () => {
  const configured = {
    AUTH_GITHUB_ID: "github-client-id",
    AUTH_GITHUB_SECRET: "github-client-value",
    DATABASE_URL: "postgres://localhost/app",
  };

  it("turns GitHub sign-in on when the OAuth app and a database are configured", () => {
    expect(isGitHubLoginEnabled(configured)).toBe(true);
  });

  it.each(["AUTH_GITHUB_ID", "AUTH_GITHUB_SECRET", "DATABASE_URL"])(
    "keeps GitHub sign-in off without %s",
    (key) => {
      expect(isGitHubLoginEnabled({ ...configured, [key]: "" })).toBe(false);
      expect(isGitHubLoginEnabled({ ...configured, [key]: undefined })).toBe(false);
    },
  );
});
