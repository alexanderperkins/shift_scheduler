import { describe, expect, it } from "vitest";
import {
  canManageEvents,
  canVolunteer,
  managedOrgId,
  type CurrentUser,
} from "@/lib/domain/permissions";

function userWith(memberships: CurrentUser["memberships"]): CurrentUser {
  return { id: "u1", name: "Test User", memberships };
}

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
