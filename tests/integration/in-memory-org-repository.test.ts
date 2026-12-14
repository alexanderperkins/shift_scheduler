import { describe, expect, it } from "vitest";
import {
  createInMemoryOrgRepository,
  withInMemoryMemberships,
} from "@/lib/repositories/in-memory-org-repository";
import { createInMemoryUserRepository } from "@/lib/repositories/in-memory-user-repository";
import type { UserRecord } from "@/lib/domain/permissions";

const org = { id: "org-a", name: "Org A", slug: "org-a" };
const users: UserRecord[] = [
  { id: "u-admin", name: "Avery", memberships: [{ orgId: "org-a", role: "ORG_ADMIN" }] },
  { id: "u-vol", name: "Ana", memberships: [{ orgId: "org-a", role: "VOLUNTEER" }] },
  { id: "u-new", name: null, memberships: [] },
];
const now = new Date("2026-12-14T12:00:00.000Z");

function newRepo() {
  return createInMemoryOrgRepository([org], users);
}

function newInvite(overrides: { expiresAt?: string; tokenHash?: string } = {}) {
  return {
    orgId: "org-a",
    role: "ORGANIZER" as const,
    tokenHash: "hash-1",
    expiresAt: "2026-12-21T12:00:00.000Z",
    createdById: "u-admin",
    ...overrides,
  };
}

describe("in-memory OrgRepository", () => {
  it("creates an org with its creator as the only org admin", async () => {
    const repo = newRepo();

    const created = await repo.createWithAdmin({ name: "Food Bank", slug: "food-bank" }, "u-new");

    expect(created).toMatchObject({ name: "Food Bank", slug: "food-bank" });
    expect(await repo.get(created.id)).toEqual(created);
    expect(await repo.listMembers(created.id)).toEqual([
      { userId: "u-new", name: "Unnamed user", role: "ORG_ADMIN" },
    ]);
    expect(await repo.slugExists("food-bank")).toBe(true);
    expect(await repo.slugExists("nope")).toBe(false);
  });

  it("returns null for an unknown org", async () => {
    expect(await newRepo().get("missing")).toBeNull();
  });

  it("lists members by role (admins, organizers, volunteers), then by name", async () => {
    const repo = newRepo();
    expect(await repo.changeMember("org-a", "u-vol", "ORGANIZER")).toBe("ok");

    expect(await repo.listMembers("org-a")).toEqual([
      { userId: "u-admin", name: "Avery", role: "ORG_ADMIN" },
      { userId: "u-vol", name: "Ana", role: "ORGANIZER" },
    ]);
  });

  it("removes a member", async () => {
    const repo = newRepo();
    expect(await repo.changeMember("org-a", "u-vol", null)).toBe("ok");

    expect((await repo.listMembers("org-a")).map((m) => m.userId)).toEqual(["u-admin"]);
    expect(repo.membershipsOf("u-vol")).toEqual([]);
  });

  it("checks the last-admin rule and the member in the same step as the change", async () => {
    const repo = newRepo();

    expect(await repo.changeMember("org-a", "u-admin", "VOLUNTEER")).toBe("last-admin");
    expect(await repo.changeMember("org-a", "u-admin", null)).toBe("last-admin");
    expect(await repo.changeMember("org-a", "u-new", "ORGANIZER")).toBe("not-member");
    expect(repo.membershipsOf("u-admin")).toEqual([{ orgId: "org-a", role: "ORG_ADMIN" }]);
    expect(repo.membershipsOf("u-new")).toEqual([]);
  });

  it("does not use up an invite for someone who is already a member", async () => {
    const repo = newRepo();
    const invite = await repo.createInvite(newInvite());

    expect(await repo.redeemInvite(invite.id, "u-vol", now)).toBe("already-member");
    expect(await repo.findInviteByTokenHash("hash-1")).toMatchObject({ usedAt: null });
    expect(repo.membershipsOf("u-vol")).toEqual([{ orgId: "org-a", role: "VOLUNTEER" }]);
  });

  it("stores an invite, finds it by token hash and lists it while open", async () => {
    const repo = newRepo();
    const invite = await repo.createInvite(newInvite());

    expect(invite).toMatchObject({ orgId: "org-a", role: "ORGANIZER", usedAt: null });
    expect(await repo.findInviteByTokenHash("hash-1")).toEqual(invite);
    expect(await repo.findInviteByTokenHash("other")).toBeNull();
    expect(await repo.listOpenInvites("org-a", now)).toEqual([invite]);
    expect(await repo.listOpenInvites("org-b", now)).toEqual([]);
  });

  it("does not list expired invites as open", async () => {
    const repo = newRepo();
    await repo.createInvite(newInvite({ expiresAt: now.toISOString() }));

    expect(await repo.listOpenInvites("org-a", now)).toEqual([]);
  });

  it("redeems an invite once: marks it used and adds the membership", async () => {
    const repo = newRepo();
    const invite = await repo.createInvite(newInvite());

    expect(await repo.redeemInvite(invite.id, "u-new", now)).toBe("joined");
    expect(await repo.redeemInvite(invite.id, "u-other", now)).toBe("used");

    expect(await repo.findInviteByTokenHash("hash-1")).toMatchObject({
      usedAt: now.toISOString(),
    });
    expect(repo.membershipsOf("u-new")).toEqual([{ orgId: "org-a", role: "ORGANIZER" }]);
    expect(await repo.listOpenInvites("org-a", now)).toEqual([]);
  });

  it("does not redeem an unknown invite", async () => {
    expect(await newRepo().redeemInvite("missing", "u-new", now)).toBe("used");
  });
});

describe("withInMemoryMemberships", () => {
  it("serves the user's current memberships from the org repository", async () => {
    const orgs = newRepo();
    const userRepo = withInMemoryMemberships(createInMemoryUserRepository(users), orgs);

    const created = await orgs.createWithAdmin({ name: "B", slug: "b" }, "u-new");
    const user = await userRepo.findCurrentUser("u-new");

    expect(user).toMatchObject({
      id: "u-new",
      memberships: [{ orgId: created.id, role: "ORG_ADMIN" }],
      orgId: created.id,
      role: "ORG_ADMIN",
    });
  });

  it("returns null for an unknown user", async () => {
    const userRepo = withInMemoryMemberships(createInMemoryUserRepository(users), newRepo());
    expect(await userRepo.findCurrentUser("nobody")).toBeNull();
  });
});

describe("in-memory OrgRepository seed invites", () => {
  it("serves seeded invites by token hash and lists the open ones", async () => {
    const seeded = {
      id: "inv-seed",
      orgId: "org-a",
      role: "VOLUNTEER" as const,
      tokenHash: "seed-hash",
      expiresAt: "2027-12-31T00:00:00.000Z",
      usedAt: null,
      createdById: "u-admin",
    };
    const repo = createInMemoryOrgRepository([org], users, [seeded]);

    expect(await repo.findInviteByTokenHash("seed-hash")).toEqual({
      id: "inv-seed",
      orgId: "org-a",
      role: "VOLUNTEER",
      expiresAt: "2027-12-31T00:00:00.000Z",
      usedAt: null,
    });
    expect(await repo.listOpenInvites("org-a", now)).toHaveLength(1);
    expect(await repo.redeemInvite("inv-seed", "u-new", now)).toBe("joined");
  });
});

describe("withInMemoryMemberships volunteer ids", () => {
  it("lists the org's volunteers from the org repository, so joins and role changes count", async () => {
    const orgs = newRepo();
    const userRepo = withInMemoryMemberships(createInMemoryUserRepository(users), orgs);
    const invite = await orgs.createInvite({ ...newInvite(), role: "VOLUNTEER" as const });

    await orgs.redeemInvite(invite.id, "u-new", now);
    expect(await userRepo.listVolunteerIds("org-a")).toEqual(["u-new", "u-vol"]);

    await orgs.changeMember("org-a", "u-vol", "ORGANIZER");
    expect(await userRepo.listVolunteerIds("org-a")).toEqual(["u-new"]);
    expect(await userRepo.listVolunteerIds("org-b")).toEqual([]);
  });
});
