import { describe, expect, it } from "vitest";
import {
  canManageEvents,
  canVolunteerIn,
  managedOrgId,
  volunteerOrgIds,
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
