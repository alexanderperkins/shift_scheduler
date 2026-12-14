import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));

const { getCurrentUser } = await import("@/lib/auth/current-user");

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  getSessionUserId.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("getCurrentUser", () => {
  it("returns null when nobody is signed in", async () => {
    getSessionUserId.mockResolvedValue(null);

    expect(await getCurrentUser()).toBeNull();
  });

  it("returns the signed-in organizer with their org, role and memberships", async () => {
    getSessionUserId.mockResolvedValue("user-organizer");

    expect(await getCurrentUser()).toEqual({
      id: "user-organizer",
      name: "Olivia Organizer",
      memberships: [
        { orgId: "org-demo", role: "ORGANIZER" },
        { orgId: "org-draft-test", role: "ORGANIZER" },
      ],
      orgId: "org-demo",
      role: "ORGANIZER",
    });
  });

  it.each([
    ["user-admin", "ORG_ADMIN"],
    ["vol-ana", "VOLUNTEER"],
  ] as const)("returns the signed-in %s as %s", async (id, role) => {
    getSessionUserId.mockResolvedValue(id);

    expect(await getCurrentUser()).toMatchObject({ id, orgId: "org-demo", role });
  });

  it("returns null when the signed-in user no longer exists", async () => {
    getSessionUserId.mockResolvedValue("deleted-user");

    expect(await getCurrentUser()).toBeNull();
  });
});
