import { describe, expect, it } from "vitest";
import {
  canManageEvents,
  canVolunteer,
  managedOrgId,
  toCurrentUser,
  type CurrentUser,
  type UserRecord,
} from "@/lib/domain/permissions";

function userWith(memberships: CurrentUser["memberships"]): CurrentUser {
  const [first] = memberships;
  return {
    id: "u1",
    name: "Test User",
    memberships,
    orgId: first?.orgId ?? null,
    role: first?.role ?? null,
  };
}

describe("toCurrentUser", () => {
  it("takes the org and role from the user's only membership", () => {
    const record: UserRecord = {
      id: "u1",
      name: "Test User",
      memberships: [{ orgId: "org-1", role: "ORGANIZER" }],
    };

    expect(toCurrentUser(record)).toEqual({
      id: "u1",
      name: "Test User",
      memberships: [{ orgId: "org-1", role: "ORGANIZER" }],
      orgId: "org-1",
      role: "ORGANIZER",
    });
  });

  it("prefers org admin over organizer over volunteer", () => {
    const user = toCurrentUser({
      id: "u1",
      name: "Test User",
      memberships: [
        { orgId: "org-a", role: "VOLUNTEER" },
        { orgId: "org-b", role: "ORGANIZER" },
        { orgId: "org-c", role: "ORG_ADMIN" },
      ],
    });
    const noAdmin = toCurrentUser({
      id: "u1",
      name: "Test User",
      memberships: [
        { orgId: "org-a", role: "VOLUNTEER" },
        { orgId: "org-b", role: "ORGANIZER" },
      ],
    });

    expect([user.orgId, user.role]).toEqual(["org-c", "ORG_ADMIN"]);
    expect([noAdmin.orgId, noAdmin.role]).toEqual(["org-b", "ORGANIZER"]);
  });

  it("breaks a tie between equal roles by org id", () => {
    const user = toCurrentUser({
      id: "u1",
      name: "Test User",
      memberships: [
        { orgId: "org-b", role: "ORGANIZER" },
        { orgId: "org-a", role: "ORGANIZER" },
      ],
    });

    expect(user.orgId).toBe("org-a");
  });

  it("sets the org and role to null for a user with no memberships", () => {
    expect(toCurrentUser({ id: "u1", name: "Test User", memberships: [] })).toEqual({
      id: "u1",
      name: "Test User",
      memberships: [],
      orgId: null,
      role: null,
    });
  });

  it("uses a placeholder name for a user without one", () => {
    expect(toCurrentUser({ id: "u1", name: null, memberships: [] }).name).toBe("Unnamed user");
  });

  it("does not mutate its input", () => {
    const record: UserRecord = Object.freeze({
      id: "u1",
      name: "Test User",
      memberships: Object.freeze([
        Object.freeze({ orgId: "org-b", role: "VOLUNTEER" as const }),
        Object.freeze({ orgId: "org-a", role: "ORG_ADMIN" as const }),
      ]),
    });
    const snapshot = structuredClone(record);

    toCurrentUser(record);

    expect(record).toEqual(snapshot);
  });
});

describe("canManageEvents", () => {
  it("allows an organizer of the org", () => {
    expect(canManageEvents(userWith([{ orgId: "org-1", role: "ORGANIZER" }]), "org-1")).toBe(true);
  });

  it("allows an org admin of the org", () => {
    expect(canManageEvents(userWith([{ orgId: "org-1", role: "ORG_ADMIN" }]), "org-1")).toBe(true);
  });

  it("denies a volunteer of the org", () => {
    expect(canManageEvents(userWith([{ orgId: "org-1", role: "VOLUNTEER" }]), "org-1")).toBe(false);
  });

  it("denies an organizer of a different org", () => {
    expect(canManageEvents(userWith([{ orgId: "org-2", role: "ORGANIZER" }]), "org-1")).toBe(false);
  });

  it("denies a signed-out visitor", () => {
    expect(canManageEvents(null, "org-1")).toBe(false);
  });

  it("uses the role from the matching org when the user belongs to several", () => {
    const user = userWith([
      { orgId: "org-1", role: "VOLUNTEER" },
      { orgId: "org-2", role: "ORGANIZER" },
    ]);

    expect(canManageEvents(user, "org-1")).toBe(false);
    expect(canManageEvents(user, "org-2")).toBe(true);
  });
});

describe("managedOrgId", () => {
  it("returns the first org the user organizes or administers", () => {
    const user = userWith([
      { orgId: "org-1", role: "VOLUNTEER" },
      { orgId: "org-2", role: "ORG_ADMIN" },
      { orgId: "org-3", role: "ORGANIZER" },
    ]);

    expect(managedOrgId(user)).toBe("org-2");
  });

  it("returns null for a volunteer or a signed-out visitor", () => {
    expect(managedOrgId(userWith([{ orgId: "org-1", role: "VOLUNTEER" }]))).toBeNull();
    expect(managedOrgId(null)).toBeNull();
  });
});

describe("canVolunteer", () => {
  it("allows a volunteer of any org", () => {
    expect(canVolunteer(userWith([{ orgId: "org-2", role: "VOLUNTEER" }]))).toBe(true);
  });

  it("allows a user who volunteers in one org and organizes another", () => {
    const user = userWith([
      { orgId: "org-1", role: "ORGANIZER" },
      { orgId: "org-2", role: "VOLUNTEER" },
    ]);
    expect(canVolunteer(user)).toBe(true);
  });

  it.each(["ORGANIZER", "ORG_ADMIN"] as const)("denies a user who is only %s", (role) => {
    expect(canVolunteer(userWith([{ orgId: "org-1", role }]))).toBe(false);
  });

  it("denies a user with no memberships", () => {
    expect(canVolunteer(userWith([]))).toBe(false);
  });

  it("denies a signed-out visitor", () => {
    expect(canVolunteer(null)).toBe(false);
  });
});
