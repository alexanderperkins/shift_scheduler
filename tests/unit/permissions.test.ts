import { describe, expect, it } from "vitest";
import {
  canManageEvents,
  canVolunteerIn,
  managedOrgId,
  managedOrgIds,
  pickManagedOrgId,
  toCurrentUser,
  volunteerOrgIds,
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

describe("canVolunteerIn", () => {
  it("allows a volunteer of the org", () => {
    expect(canVolunteerIn(userWith([{ orgId: "org-1", role: "VOLUNTEER" }]), "org-1")).toBe(true);
  });

  it.each(["ORGANIZER", "ORG_ADMIN"] as const)("denies an %s of the org", (role) => {
    expect(canVolunteerIn(userWith([{ orgId: "org-1", role }]), "org-1")).toBe(false);
  });

  it("denies a volunteer of a different org", () => {
    expect(canVolunteerIn(userWith([{ orgId: "org-2", role: "VOLUNTEER" }]), "org-1")).toBe(false);
  });

  it("denies a signed-out visitor", () => {
    expect(canVolunteerIn(null, "org-1")).toBe(false);
  });
});

describe("volunteerOrgIds", () => {
  it("lists only the orgs where the user is a volunteer, in membership order", () => {
    const user = userWith([
      { orgId: "org-1", role: "VOLUNTEER" },
      { orgId: "org-2", role: "ORGANIZER" },
      { orgId: "org-3", role: "VOLUNTEER" },
    ]);

    expect(volunteerOrgIds(user)).toEqual(["org-1", "org-3"]);
  });

  it("returns an empty list for a signed-out visitor", () => {
    expect(volunteerOrgIds(null)).toEqual([]);
  });
});

describe("pickManagedOrgId", () => {
  const twoOrgs = userWith([
    { orgId: "org-a", role: "ORGANIZER" },
    { orgId: "org-v", role: "VOLUNTEER" },
    { orgId: "org-b", role: "ORG_ADMIN" },
  ]);

  it("uses the org named in the URL when the user manages it", () => {
    expect(pickManagedOrgId(twoOrgs, "org-b")).toBe("org-b");
    expect(pickManagedOrgId(twoOrgs, "org-a")).toBe("org-a");
  });

  it("falls back to the first managed org when the URL names none", () => {
    expect(pickManagedOrgId(twoOrgs, undefined)).toBe("org-a");
    expect(pickManagedOrgId(twoOrgs, "")).toBe("org-a");
  });

  it("refuses an org the user only volunteers in or doesn't belong to, instead of falling back", () => {
    expect(pickManagedOrgId(twoOrgs, "org-v")).toBeNull();
    expect(pickManagedOrgId(twoOrgs, "org-x")).toBeNull();
  });

  it("ignores a repeated query parameter's extra values and anything that isn't a string", () => {
    expect(pickManagedOrgId(twoOrgs, ["org-b", "org-a"])).toBe("org-b");
    expect(pickManagedOrgId(twoOrgs, 42)).toBe("org-a");
  });

  it("is null for signed-out visitors and users who manage no org", () => {
    expect(pickManagedOrgId(null, "org-a")).toBeNull();
    expect(
      pickManagedOrgId(userWith([{ orgId: "org-v", role: "VOLUNTEER" }]), undefined),
    ).toBeNull();
  });
});

describe("managedOrgIds", () => {
  it("lists every org the user organizes or administers, in membership order", () => {
    const user = userWith([
      { orgId: "org-a", role: "ORGANIZER" },
      { orgId: "org-v", role: "VOLUNTEER" },
      { orgId: "org-b", role: "ORG_ADMIN" },
    ]);

    expect(managedOrgIds(user)).toEqual(["org-a", "org-b"]);
    expect(managedOrgIds(null)).toEqual([]);
  });
});
