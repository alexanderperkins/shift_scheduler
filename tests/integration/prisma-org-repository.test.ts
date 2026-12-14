import { describe, expect, it } from "vitest";
import {
  createPrismaOrgRepository,
  type InviteRow,
  type OrgRowSource,
} from "@/lib/repositories/prisma-org-repository";

const orgRow = { id: "org-a", name: "Org A", slug: "org-a" };
const inviteRow: InviteRow = {
  id: "inv-1",
  orgId: "org-a",
  role: "ORGANIZER",
  expiresAt: new Date("2026-12-21T12:00:00.000Z"),
  usedAt: null,
};
const invite = {
  id: "inv-1",
  orgId: "org-a",
  role: "ORGANIZER",
  expiresAt: "2026-12-21T12:00:00.000Z",
  usedAt: null,
};
const now = new Date("2026-12-14T12:00:00.000Z");

function fakeSource(options: { redeemCount?: number; joinedCount?: number } = {}) {
  const calls: [string, unknown][] = [];
  const record =
    <T>(name: string, result: T) =>
    async (args: unknown): Promise<T> => {
      calls.push([name, args]);
      return result;
    };
  const source: OrgRowSource = {
    org: {
      findUnique: record("org.findUnique", orgRow),
      count: record("org.count", 1),
      create: record("org.create", orgRow),
    },
    membership: {
      findMany: record("membership.findMany", [
        { userId: "u-vol", role: "VOLUNTEER" as const, user: { name: "Ana" } },
        { userId: "u-admin", role: "ORG_ADMIN" as const, user: { name: null } },
      ]),
      update: record("membership.update", {}),
      delete: record("membership.delete", {}),
      createMany: record("membership.createMany", { count: options.joinedCount ?? 1 }),
    },
    invite: {
      create: record("invite.create", inviteRow),
      findUnique: record("invite.findUnique", inviteRow),
      findMany: record("invite.findMany", [inviteRow]),
      updateMany: record("invite.updateMany", { count: options.redeemCount ?? 1 }),
    },
    $queryRaw: async (query: TemplateStringsArray, ...values: unknown[]) => {
      calls.push(["$queryRaw", [query.join("?"), ...values]]);
      return [{ id: "org-a" }];
    },
    async $transaction(fn) {
      calls.push(["$transaction", null]);
      return fn(source);
    },
  };
  return { source, calls };
}

describe("Prisma OrgRepository", () => {
  it("creates the org and its admin membership in one nested write", async () => {
    const { source, calls } = fakeSource();

    const created = await createPrismaOrgRepository(source).createWithAdmin(
      { name: "Org A", slug: "org-a" },
      "u-admin",
    );

    expect(created).toEqual(orgRow);
    expect(calls).toEqual([
      [
        "org.create",
        {
          data: {
            name: "Org A",
            slug: "org-a",
            memberships: { create: { userId: "u-admin", role: "ORG_ADMIN" } },
          },
          select: { id: true, name: true, slug: true },
        },
      ],
    ]);
  });

  it("gets an org and checks whether a slug is taken", async () => {
    const { source, calls } = fakeSource();
    const repo = createPrismaOrgRepository(source);

    expect(await repo.get("org-a")).toEqual(orgRow);
    expect(await repo.slugExists("org-a")).toBe(true);
    expect(calls).toEqual([
      ["org.findUnique", { where: { id: "org-a" }, select: { id: true, name: true, slug: true } }],
      ["org.count", { where: { slug: "org-a" } }],
    ]);
  });

  it("lists members with only their id, name and role, admins first", async () => {
    const { source, calls } = fakeSource();

    expect(await createPrismaOrgRepository(source).listMembers("org-a")).toEqual([
      { userId: "u-admin", name: "Unnamed user", role: "ORG_ADMIN" },
      { userId: "u-vol", name: "Ana", role: "VOLUNTEER" },
    ]);
    expect(calls).toEqual([
      [
        "membership.findMany",
        {
          where: { orgId: "org-a" },
          select: { userId: true, role: true, user: { select: { name: true } } },
        },
      ],
    ]);
  });

  it("locks the org, checks the last-admin rule and changes the role in one transaction", async () => {
    const { source, calls } = fakeSource();
    source.membership.findMany = async (args) => {
      calls.push(["membership.findMany", args]);
      return [
        { userId: "u-vol", role: "VOLUNTEER", user: { name: "Ana" } },
        { userId: "u-admin", role: "ORG_ADMIN", user: { name: "Avery" } },
      ];
    };
    const repo = createPrismaOrgRepository(source);

    expect(await repo.changeMember("org-a", "u-vol", "ORGANIZER")).toBe("ok");

    const where = { userId_orgId: { userId: "u-vol", orgId: "org-a" } };
    expect(calls.map(([name]) => name)).toEqual([
      "$transaction",
      "$queryRaw",
      "membership.findMany",
      "membership.update",
    ]);
    expect(calls[1]).toEqual([
      "$queryRaw",
      ['SELECT "id" FROM "Org" WHERE "id" = ? FOR UPDATE', "org-a"],
    ]);
    expect(calls[3]).toEqual(["membership.update", { where, data: { role: "ORGANIZER" } }]);
  });

  it("removes a member inside the same locked transaction", async () => {
    const { source, calls } = fakeSource();

    expect(await createPrismaOrgRepository(source).changeMember("org-a", "u-vol", null)).toBe("ok");
    expect(calls.at(-1)).toEqual([
      "membership.delete",
      { where: { userId_orgId: { userId: "u-vol", orgId: "org-a" } } },
    ]);
  });

  it("writes nothing when the change would leave no admin, or the user isn't a member", async () => {
    const { source, calls } = fakeSource();
    const repo = createPrismaOrgRepository(source);

    expect(await repo.changeMember("org-a", "u-admin", "VOLUNTEER")).toBe("last-admin");
    expect(await repo.changeMember("org-a", "u-new", null)).toBe("not-member");
    expect(calls.map(([name]) => name)).not.toContain("membership.update");
    expect(calls.map(([name]) => name)).not.toContain("membership.delete");
  });

  it("creates, finds and lists open invites as ISO strings", async () => {
    const { source, calls } = fakeSource();
    const repo = createPrismaOrgRepository(source);
    const select = { id: true, orgId: true, role: true, expiresAt: true, usedAt: true };

    const created = await repo.createInvite({
      orgId: "org-a",
      role: "ORGANIZER",
      tokenHash: "h",
      expiresAt: "2026-12-21T12:00:00.000Z",
      createdById: "u-admin",
    });
    expect(created).toEqual(invite);
    expect(await repo.findInviteByTokenHash("h")).toEqual(invite);
    expect(await repo.listOpenInvites("org-a", now)).toEqual([invite]);

    expect(calls).toEqual([
      [
        "invite.create",
        {
          data: {
            orgId: "org-a",
            role: "ORGANIZER",
            tokenHash: "h",
            expiresAt: new Date("2026-12-21T12:00:00.000Z"),
            createdById: "u-admin",
          },
          select,
        },
      ],
      ["invite.findUnique", { where: { tokenHash: "h" }, select }],
      [
        "invite.findMany",
        {
          where: { orgId: "org-a", usedAt: null, expiresAt: { gt: now } },
          orderBy: { expiresAt: "asc" },
          select,
        },
      ],
    ]);
  });

  it("returns null for a missing invite", async () => {
    const { source } = fakeSource();
    source.invite.findUnique = async () => null;
    expect(await createPrismaOrgRepository(source).findInviteByTokenHash("x")).toBeNull();
  });

  it("redeems an unused invite and adds the membership in one transaction", async () => {
    const { source, calls } = fakeSource();

    expect(await createPrismaOrgRepository(source).redeemInvite("inv-1", "u-new", now)).toBe(
      "joined",
    );
    expect(calls).toEqual([
      ["$transaction", null],
      [
        "invite.updateMany",
        { where: { id: "inv-1", usedAt: null }, data: { usedAt: now, usedById: "u-new" } },
      ],
      ["invite.findUnique", { where: { id: "inv-1" }, select: { orgId: true, role: true } }],
      [
        "membership.createMany",
        {
          data: [{ userId: "u-new", orgId: "org-a", role: "ORGANIZER" }],
          skipDuplicates: true,
        },
      ],
    ]);
  });

  it("rolls back the claim when the user already joined the org, and says so", async () => {
    const { source } = fakeSource({ joinedCount: 0 });
    let committed = false;
    source.$transaction = async (fn) => {
      const result = await fn(source);
      committed = true;
      return result;
    };

    expect(await createPrismaOrgRepository(source).redeemInvite("inv-1", "u-vol", now)).toBe(
      "already-member",
    );
    expect(committed).toBe(false);
  });

  it("adds no membership when the invite was already used", async () => {
    const { source, calls } = fakeSource({ redeemCount: 0 });

    expect(await createPrismaOrgRepository(source).redeemInvite("inv-1", "u-new", now)).toBe(
      "used",
    );
    expect(calls.map(([name]) => name)).toEqual(["$transaction", "invite.updateMany"]);
  });
});
