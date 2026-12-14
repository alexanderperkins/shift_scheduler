import { describe, expect, it } from "vitest";
import { safeCallbackUrl, signInRedirect } from "@/lib/auth/protected-paths";

describe("signInRedirect", () => {
  it.each(["/organizer", "/organizer/events/spring-fair", "/orgs/new", "/orgs/org-1/join/tok"])(
    "sends a signed-out visitor of %s to sign-in, with the page as the callback",
    (pathname) => {
      expect(signInRedirect(pathname, "", false)).toBe(
        `/signin?callbackUrl=${encodeURIComponent(pathname)}`,
      );
    },
  );

  it("keeps the query string in the callback url", () => {
    expect(signInRedirect("/organizer/events/x", "?shift=s1", false)).toBe(
      "/signin?callbackUrl=%2Forganizer%2Fevents%2Fx%3Fshift%3Ds1",
    );
  });

  it("lets a signed-in visitor through", () => {
    expect(signInRedirect("/organizer/events/x", "", true)).toBeNull();
  });

  it.each(["/", "/shifts", "/signin", "/api/auth/session", "/organizers", "/orgsx"])(
    "lets a signed-out visitor see the public path %s",
    (pathname) => {
      expect(signInRedirect(pathname, "", false)).toBeNull();
    },
  );
});

describe("safeCallbackUrl", () => {
  it.each(["/organizer", "/organizer/events/x?shift=s1", "/"])(
    "keeps the same-origin path %s",
    (url) => {
      expect(safeCallbackUrl(url)).toBe(url);
    },
  );

  it.each([
    ["missing", undefined],
    ["null", null],
    ["empty", ""],
    ["an absolute url", "https://evil.example/organizer"],
    ["a protocol-relative url", "//evil.example"],
    ["a backslash trick", "/\\evil.example"],
    ["a relative path", "organizer"],
    ["a repeated query parameter", ["/organizer", "/shifts"]],
    ["a number", 42],
  ])("falls back to the home page when the callback is %s", (_label, input) => {
    expect(safeCallbackUrl(input)).toBe("/");
  });
});
