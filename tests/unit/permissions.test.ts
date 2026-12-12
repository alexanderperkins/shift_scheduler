import { describe, expect, it } from "vitest";
import { canManageEvents, type CurrentUser } from "@/lib/domain/permissions";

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
