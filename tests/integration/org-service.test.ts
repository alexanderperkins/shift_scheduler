import { beforeEach, describe, expect, it } from "vitest";
import type { CurrentUser, UserRecord } from "@/lib/domain/permissions";
import { toCurrentUser } from "@/lib/domain/permissions";
import { createInMemoryOrgRepository } from "@/lib/repositories/in-memory-org-repository";
import type { OrgRepository } from "@/lib/repositories/org-repository";
import { hashInviteToken } from "@/lib/orgs/invite-token";
import {
  changeMemberRole,
  createInvite,
  createOrg,
  loadOrgPage,
  previewInvite,
  redeemInvite,
  removeMember,
  type OrgDeps,
} from "@/lib/orgs/org-service";

const users: UserRecord[] = [
  { id: "u-admin", name: "Avery", memberships: [{ orgId: "org-a", role: "ORG_ADMIN" }] },
  { id: "u-org", name: "Olivia", memberships: [{ orgId: "org-a", role: "ORGANIZER" }] },
  { id: "u-vol", name: "Ana", memberships: [{ orgId: "org-a", role: "VOLUNTEER" }] },
  { id: "u-other-admin", name: "Bo", memberships: [{ orgId: "org-b", role: "ORG_ADMIN" }] },
  { id: "u-new", name: "Nia", memberships: [] },
];
const orgs = [
  { id: "org-a", name: "Org A", slug: "org-a" },
  { id: "org-b", name: "Org B", slug: "org-b" },
];

let repo: ReturnType<typeof createInMemoryOrgRepository>;
let clock: Date;
let tokens: number;

beforeEach(() => {
  repo = createInMemoryOrgRepository(orgs, users);
  clock = new Date("2026-12-14T12:00:00.000Z");
  tokens = 0;
});

/** The user as getCurrentUser would load them right now, memberships included. */
function as(userId: string | null): OrgDeps {
  const record = users.find((u) => u.id === userId);
  const user: CurrentUser | null = record
    ? toCurrentUser({ ...record, memberships: repo.membershipsOf(record.id) })
    : null;
  return { user, orgs: repo as OrgRepository, now: () => clock, newToken: () => `tok-${++tokens}` };
}

describe("createOrg", () => {
  it("creates the org and makes the signed-in creator its org admin", async () => {
    const result = await createOrg(as("u-new"), { name: "Campus Food Bank" });

    expect(result.status).toBe("saved");
    if (result.status !== "saved") return;
    expect(await repo.get(result.id)).toMatchObject({
      name: "Campus Food Bank",
      slug: "campus-food-bank",
    });
    expect(repo.membershipsOf("u-new")).toEqual([{ orgId: result.id, role: "ORG_ADMIN" }]);
  });

  it("picks the next free slug when the name's slug is taken", async () => {
    await createOrg(as("u-new"), { name: "Org A" });
    const third = await createOrg(as("u-new"), { name: "org a" });

    if (third.status !== "saved") throw new Error("expected saved");
    expect((await repo.get(third.id))?.slug).toBe("org-a-3");
  });

  it("refuses a signed-out visitor before validating", async () => {
    expect(await createOrg(as(null), { name: "" })).toEqual({ status: "forbidden" });
  });

  it("returns field errors and creates nothing for an invalid name", async () => {
    expect(await createOrg(as("u-new"), { name: " " })).toEqual({
      status: "invalid",
      errors: { name: "Organization name is required." },
    });
    expect(repo.membershipsOf("u-new")).toEqual([]);
  });
});

describe("createInvite", () => {
  it("lets an org admin create a single-use link with a role that expires in 7 days", async () => {
    const result = await createInvite(as("u-admin"), "org-a", "ORGANIZER");

    expect(result).toEqual({
      status: "saved",
      token: "tok-1",
      role: "ORGANIZER",
      expiresAt: "2026-12-21T12:00:00.000Z",
    });
    expect(await repo.findInviteByTokenHash(hashInviteToken("tok-1"))).toMatchObject({
      orgId: "org-a",
      role: "ORGANIZER",
      usedAt: null,
    });
  });

  it("stores only a hash of the token", async () => {
    await createInvite(as("u-admin"), "org-a", "VOLUNTEER");
    expect(await repo.findInviteByTokenHash("tok-1")).toBeNull();
  });

  it("refuses organizers, volunteers, signed-out visitors and admins of another org", async () => {
    for (const userId of ["u-org", "u-vol", null, "u-other-admin"]) {
      expect(await createInvite(as(userId), "org-a", "VOLUNTEER")).toEqual({
        status: "forbidden",
      });
    }
    expect(await repo.listOpenInvites("org-a", clock)).toEqual([]);
  });

  it("rejects an unknown role", async () => {
    expect(await createInvite(as("u-admin"), "org-a", "SUPERUSER")).toEqual({
      status: "invalid",
      errors: { role: "Choose a role." },
    });
  });

  it("refuses a non-string org id", async () => {
    expect(await createInvite(as("u-admin"), 42, "VOLUNTEER")).toEqual({ status: "forbidden" });
  });
});

describe("redeemInvite", () => {
  async function inviteToken(role: "ORGANIZER" | "VOLUNTEER" = "ORGANIZER"): Promise<string> {
    const result = await createInvite(as("u-admin"), "org-a", role);
    if (result.status !== "saved") throw new Error("expected saved");
    return result.token;
  }

  it("adds the signed-in user to the org with the invite's role", async () => {
    const token = await inviteToken();

    expect(await redeemInvite(as("u-new"), "org-a", token)).toEqual({
      status: "joined",
      orgId: "org-a",
      role: "ORGANIZER",
    });
    expect(repo.membershipsOf("u-new")).toEqual([{ orgId: "org-a", role: "ORGANIZER" }]);
  });

  it("rejects a reused invite", async () => {
    const token = await inviteToken();
    await redeemInvite(as("u-new"), "org-a", token);

    expect(await redeemInvite(as("u-other-admin"), "org-a", token)).toEqual({
      status: "rejected",
      reason: "used",
    });
    expect(repo.membershipsOf("u-other-admin")).toEqual([{ orgId: "org-b", role: "ORG_ADMIN" }]);
  });

  it("rejects an expired invite", async () => {
    const token = await inviteToken();
    clock = new Date("2026-12-21T12:00:00.000Z");

    expect(await redeemInvite(as("u-new"), "org-a", token)).toEqual({
      status: "rejected",
      reason: "expired",
    });
    expect(repo.membershipsOf("u-new")).toEqual([]);
  });

  it("rejects an invite used through another org's link", async () => {
    const token = await inviteToken();

    expect(await redeemInvite(as("u-new"), "org-b", token)).toEqual({
      status: "rejected",
      reason: "wrong-org",
    });
    expect(repo.membershipsOf("u-new")).toEqual([]);
  });

  it("rejects an unknown or malformed token", async () => {
    expect(await redeemInvite(as("u-new"), "org-a", "nope")).toEqual({
      status: "rejected",
      reason: "not-found",
    });
    expect(await redeemInvite(as("u-new"), "org-a", 42)).toEqual({
      status: "rejected",
      reason: "not-found",
    });
    expect(await redeemInvite(as("u-new"), "org-a", "x".repeat(200))).toEqual({
      status: "rejected",
      reason: "not-found",
    });
  });

  it("rejects a user who already belongs to the org, and leaves the invite unused", async () => {
    const token = await inviteToken();

    expect(await redeemInvite(as("u-vol"), "org-a", token)).toEqual({
      status: "rejected",
      reason: "already-member",
    });
    expect(await repo.findInviteByTokenHash(hashInviteToken(token))).toMatchObject({
      usedAt: null,
    });
  });

  it("refuses a signed-out visitor", async () => {
    const token = await inviteToken();
    expect(await redeemInvite(as(null), "org-a", token)).toEqual({ status: "forbidden" });
  });

  it("reports a lost race as used when the invite was redeemed in between", async () => {
    const token = await inviteToken();
    const deps = as("u-new");
    const racing: OrgDeps = {
      ...deps,
      orgs: { ...repo, redeemInvite: async () => "used" } as OrgRepository,
    };

    expect(await redeemInvite(racing, "org-a", token)).toEqual({
      status: "rejected",
      reason: "used",
    });
  });

  it("reports already a member when the user joined the org in between", async () => {
    const token = await inviteToken();
    const deps = as("u-new");
    const racing: OrgDeps = {
      ...deps,
      orgs: { ...repo, redeemInvite: async () => "already-member" } as OrgRepository,
    };

    expect(await redeemInvite(racing, "org-a", token)).toEqual({
      status: "rejected",
      reason: "already-member",
    });
  });
});

describe("previewInvite", () => {
  it("shows the org name and role for a valid link without using it", async () => {
    const created = await createInvite(as("u-admin"), "org-a", "VOLUNTEER");
    if (created.status !== "saved") throw new Error("expected saved");

    expect(await previewInvite(as("u-new"), "org-a", created.token)).toEqual({
      check: "ok",
      orgName: "Org A",
      role: "VOLUNTEER",
    });
    expect(await repo.listOpenInvites("org-a", clock)).toHaveLength(1);
  });

  it("names no org for a link that doesn't match its invite", async () => {
    const created = await createInvite(as("u-admin"), "org-a", "VOLUNTEER");
    if (created.status !== "saved") throw new Error("expected saved");

    expect(await previewInvite(as("u-new"), "org-b", created.token)).toEqual({
      check: "wrong-org",
      orgName: null,
      role: null,
    });
    expect(await previewInvite(as("u-new"), "org-a", "nope")).toEqual({
      check: "not-found",
      orgName: null,
      role: null,
    });
  });
});

describe("changeMemberRole", () => {
  it("lets an admin promote a volunteer to organizer and demote an organizer", async () => {
    expect(await changeMemberRole(as("u-admin"), "org-a", "u-vol", "ORGANIZER")).toEqual({
      status: "saved",
    });
    expect(await changeMemberRole(as("u-admin"), "org-a", "u-org", "VOLUNTEER")).toEqual({
      status: "saved",
    });
    expect(repo.membershipsOf("u-vol")).toEqual([{ orgId: "org-a", role: "ORGANIZER" }]);
    expect(repo.membershipsOf("u-org")).toEqual([{ orgId: "org-a", role: "VOLUNTEER" }]);
  });

  it("blocks demoting the last admin", async () => {
    expect(await changeMemberRole(as("u-admin"), "org-a", "u-admin", "ORGANIZER")).toEqual({
      status: "last-admin",
    });
    expect(repo.membershipsOf("u-admin")).toEqual([{ orgId: "org-a", role: "ORG_ADMIN" }]);
  });

  it("refuses non-admins before looking at the input", async () => {
    expect(await changeMemberRole(as("u-org"), "org-a", "u-vol", "BAD")).toEqual({
      status: "forbidden",
    });
    expect(await changeMemberRole(as("u-other-admin"), "org-a", "u-vol", "ORGANIZER")).toEqual({
      status: "forbidden",
    });
  });

  it("rejects an unknown role and a user outside the org", async () => {
    expect(await changeMemberRole(as("u-admin"), "org-a", "u-vol", "BOSS")).toEqual({
      status: "invalid",
      errors: { role: "Choose a role." },
    });
    expect(await changeMemberRole(as("u-admin"), "org-a", "u-new", "ORGANIZER")).toEqual({
      status: "not-found",
    });
    expect(await changeMemberRole(as("u-admin"), "org-a", 7, "ORGANIZER")).toEqual({
      status: "not-found",
    });
  });
});

describe("member changes racing each other", () => {
  it("reports last-admin when the repository finds the last admin at write time", async () => {
    // Another admin stepped down between this request's read and its write.
    const racing: OrgDeps = {
      ...as("u-admin"),
      orgs: { ...repo, changeMember: async () => "last-admin" } as OrgRepository,
    };

    expect(await changeMemberRole(racing, "org-a", "u-admin", "ORGANIZER")).toEqual({
      status: "last-admin",
    });
    expect(await removeMember(racing, "org-a", "u-admin")).toEqual({ status: "last-admin" });
  });

  it("reports not-found when the member left before the write", async () => {
    const racing: OrgDeps = {
      ...as("u-admin"),
      orgs: { ...repo, changeMember: async () => "not-member" } as OrgRepository,
    };

    expect(await removeMember(racing, "org-a", "u-vol")).toEqual({ status: "not-found" });
  });
});

describe("removeMember", () => {
  it("lets an admin remove a member", async () => {
    expect(await removeMember(as("u-admin"), "org-a", "u-org")).toEqual({ status: "saved" });
    expect(repo.membershipsOf("u-org")).toEqual([]);
  });

  it("blocks removing the last admin", async () => {
    expect(await removeMember(as("u-admin"), "org-a", "u-admin")).toEqual({
      status: "last-admin",
    });
  });

  it("refuses non-admins and reports non-members", async () => {
    expect(await removeMember(as("u-org"), "org-a", "u-vol")).toEqual({ status: "forbidden" });
    expect(await removeMember(as("u-admin"), "org-a", "u-other-admin")).toEqual({
      status: "not-found",
    });
  });
});

describe("loadOrgPage", () => {
  const event = {
    id: "fair",
    orgId: "org-a",
    name: "Fair",
    category: "OTHER" as const,
    address: null,
  };
  const shifts = [
    {
      id: "s-past",
      eventId: "fair",
      start: "2026-12-13T09:00:00.000Z",
      end: "2026-12-13T10:00:00.000Z",
      minStaff: 1,
      maxStaff: 2,
      cancelled: false,
      assignedVolunteerIds: [],
    },
    {
      id: "s-next",
      eventId: "fair",
      start: "2026-12-20T09:00:00.000Z",
      end: "2026-12-20T10:00:00.000Z",
      minStaff: 1,
      maxStaff: 2,
      cancelled: false,
      assignedVolunteerIds: [],
    },
  ];
  const pageDeps = (userId: string | null) => ({
    ...as(userId),
    events: { listByOrg: async (orgId: string) => (orgId === "org-a" ? [event] : []) },
    shifts: { listAll: async () => shifts },
  });

  it("gives any member the org, its events with their next shift, and the members", async () => {
    const page = await loadOrgPage(pageDeps("u-vol"), "org-a");

    expect(page.status).toBe("ok");
    if (page.status !== "ok") return;
    expect(page.org.name).toBe("Org A");
    expect(page.role).toBe("VOLUNTEER");
    expect(page.events).toEqual([
      { id: "fair", name: "Fair", nextStart: "2026-12-20T09:00:00.000Z", upcomingShiftCount: 1 },
    ]);
    expect(page.members.map((m) => m.userId)).toEqual(["u-admin", "u-org", "u-vol"]);
    expect(page.canManageMembers).toBe(false);
    expect(page.canManageEvents).toBe(false);
    expect(page.invites).toEqual([]);
  });

  it("lets an admin manage members and see open invites, and an organizer manage events", async () => {
    await createInvite(as("u-admin"), "org-a", "VOLUNTEER");

    const admin = await loadOrgPage(pageDeps("u-admin"), "org-a");
    const organizer = await loadOrgPage(pageDeps("u-org"), "org-a");

    expect(admin).toMatchObject({ canManageMembers: true, canManageEvents: true });
    if (admin.status === "ok") expect(admin.invites).toHaveLength(1);
    expect(organizer).toMatchObject({
      canManageMembers: false,
      canManageEvents: true,
      invites: [],
    });
  });

  it("refuses anyone outside the org, and signed-out visitors", async () => {
    expect(await loadOrgPage(pageDeps("u-other-admin"), "org-a")).toEqual({ status: "forbidden" });
    expect(await loadOrgPage(pageDeps(null), "org-a")).toEqual({ status: "forbidden" });
    expect(await loadOrgPage(pageDeps("u-admin"), 42)).toEqual({ status: "forbidden" });
  });

  it("reports an org the member's membership points at but that no longer exists", async () => {
    const gone = {
      ...pageDeps("u-vol"),
      orgs: { ...repo, get: async () => null } as OrgRepository,
    };
    expect(await loadOrgPage(gone, "org-a")).toEqual({ status: "not-found" });
  });
});
