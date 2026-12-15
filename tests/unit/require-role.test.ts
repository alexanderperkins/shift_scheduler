import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser, Role } from "@/lib/domain/permissions";
import { orgAdmin, organizer, signedOut, volunteer } from "../helpers/users";

const getCurrentUser = vi.fn<() => Promise<CurrentUser | null>>();
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser }));

const { requireRole, ForbiddenError } = await import("@/lib/auth/require-role");

const ORG = "org-1";
const OTHER_ORG = "org-2";

const usersByRole: Readonly<Record<Role, (orgId: string) => CurrentUser>> = {
  ORG_ADMIN: (orgId) => orgAdmin("u-admin", orgId),
  ORGANIZER: (orgId) => organizer("u-organizer", orgId),
  VOLUNTEER: (orgId) => volunteer("u-volunteer", orgId),
};
const ALL_ROLES = Object.keys(usersByRole) as Role[];

async function expectForbidden(promise: Promise<unknown>): Promise<void> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ForbiddenError);
  expect(error).toMatchObject({ status: 403 });
}

beforeEach(() => {
  getCurrentUser.mockReset();
});

describe("requireRole", () => {
  it.each(ALL_ROLES)("allows an %s of the org when that role is required", async (role) => {
    const user = usersByRole[role](ORG);
    getCurrentUser.mockResolvedValue(user);

    await expect(requireRole(ORG, [role])).resolves.toEqual(user);
  });

  it.each(ALL_ROLES)("denies an %s of the org when only other roles are allowed", async (role) => {
    getCurrentUser.mockResolvedValue(usersByRole[role](ORG));
    const others = ALL_ROLES.filter((r) => r !== role);

    await expectForbidden(requireRole(ORG, others));
  });

  it("allows a user whose role is any one of the listed roles", async () => {
    getCurrentUser.mockResolvedValue(organizer("u-organizer", ORG));

    await expect(requireRole(ORG, ["ORGANIZER", "ORG_ADMIN"])).resolves.toMatchObject({
      id: "u-organizer",
    });
  });

  it.each(ALL_ROLES)("denies an %s of another org, even with the required role", async (role) => {
    getCurrentUser.mockResolvedValue(usersByRole[role](OTHER_ORG));

    await expectForbidden(requireRole(ORG, ALL_ROLES));
  });

  it("uses the role in the requested org when the user belongs to several", async () => {
    const user: CurrentUser = {
      id: "u-mixed",
      name: "Mixed",
      memberships: [
        { orgId: ORG, role: "VOLUNTEER" },
        { orgId: OTHER_ORG, role: "ORG_ADMIN" },
      ],
      orgId: OTHER_ORG,
      role: "ORG_ADMIN",
    };
    getCurrentUser.mockResolvedValue(user);

    await expectForbidden(requireRole(ORG, ["ORG_ADMIN"]));
    await expect(requireRole(OTHER_ORG, ["ORG_ADMIN"])).resolves.toEqual(user);
  });

  it("denies a user with no memberships", async () => {
    getCurrentUser.mockResolvedValue({
      id: "u-new",
      name: "New",
      memberships: [],
      orgId: null,
      role: null,
    });

    await expectForbidden(requireRole(ORG, ALL_ROLES));
  });

  it("denies a signed-out visitor", async () => {
    getCurrentUser.mockResolvedValue(signedOut);

    await expectForbidden(requireRole(ORG, ALL_ROLES));
  });

  it("denies everyone when no roles are allowed", async () => {
    getCurrentUser.mockResolvedValue(orgAdmin("u-admin", ORG));

    await expectForbidden(requireRole(ORG, []));
  });
});

describe("ForbiddenError", () => {
  it("is an Error with status 403", () => {
    const error = new ForbiddenError();

    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(403);
    expect(error.name).toBe("ForbiddenError");
  });
});
