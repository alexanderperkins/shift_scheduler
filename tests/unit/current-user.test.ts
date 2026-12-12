import { afterEach, describe, expect, it, vi } from "vitest";
import { getCurrentUser } from "@/lib/auth/current-user";

afterEach(() => vi.unstubAllEnvs());

describe("getCurrentUser (stub until requireRole lands)", () => {
  it("returns the demo organizer by default", async () => {
    vi.stubEnv("DEMO_USER_ROLE", "");

    expect(await getCurrentUser()).toEqual({
      id: "user-organizer",
      name: "Olivia Organizer",
      memberships: [{ orgId: "org-demo", role: "ORGANIZER" }],
    });
  });

  it.each([
    ["ORG_ADMIN", "user-admin"],
    ["VOLUNTEER", "vol-ana"],
  ] as const)("returns the demo %s when DEMO_USER_ROLE asks for it", async (role, id) => {
    vi.stubEnv("DEMO_USER_ROLE", role);

    expect(await getCurrentUser()).toMatchObject({ id, memberships: [{ role }] });
  });

  it("returns null when DEMO_USER_ROLE is SIGNED_OUT", async () => {
    vi.stubEnv("DEMO_USER_ROLE", "SIGNED_OUT");

    expect(await getCurrentUser()).toBeNull();
  });
});
