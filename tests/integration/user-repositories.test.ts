import { describe, expect, it } from "vitest";
import { DEMO_ACCOUNTS } from "@/lib/auth/demo-accounts";
import { createInMemoryUserRepository } from "@/lib/repositories/in-memory-user-repository";
import {
  createPrismaUserRepository,
  type UserRow,
  type UserRowSource,
} from "@/lib/repositories/prisma-user-repository";
import { seedUserRecords } from "@/lib/repositories/seed-users";

describe("in-memory UserRepository", () => {
  it("returns a seeded user with their memberships, org and role", async () => {
    const repo = createInMemoryUserRepository(seedUserRecords);

    expect(await repo.findCurrentUser("user-admin")).toEqual({
      id: "user-admin",
      name: "Avery Admin",
      memberships: [
        { orgId: "org-demo", role: "ORG_ADMIN" },
        // Also an admin of the Draft Test Club demo org (seed-draft-demo.ts); org-demo stays primary.
        { orgId: "org-draft-test", role: "ORG_ADMIN" },
      ],
      orgId: "org-demo",
      role: "ORG_ADMIN",
    });
  });

  it("returns null for an unknown id", async () => {
    expect(
      await createInMemoryUserRepository(seedUserRecords).findCurrentUser("nobody"),
    ).toBeNull();
  });

  it("lists the ids of an org's volunteers only, not its organizers or other orgs' volunteers", async () => {
    const repo = createInMemoryUserRepository([
      { id: "v2", name: "V2", memberships: [{ orgId: "org-1", role: "VOLUNTEER" }] },
      { id: "o1", name: "O1", memberships: [{ orgId: "org-1", role: "ORGANIZER" }] },
      { id: "x1", name: "X1", memberships: [{ orgId: "org-2", role: "VOLUNTEER" }] },
      {
        id: "v1",
        name: "V1",
        memberships: [
          { orgId: "org-2", role: "ORGANIZER" },
          { orgId: "org-1", role: "VOLUNTEER" },
        ],
      },
    ]);

    expect(await repo.listVolunteerIds("org-1")).toEqual(["v1", "v2"]);
    expect(await repo.listVolunteerIds("no-org")).toEqual([]);
  });

  it("has every demo account, with the name and role it is offered under", async () => {
    const repo = createInMemoryUserRepository(seedUserRecords);

    for (const account of DEMO_ACCOUNTS) {
      expect(await repo.findCurrentUser(account.id)).toMatchObject({
        name: account.name,
        role: account.role,
      });
    }
  });
});

function fakeSource(rows: UserRow[]): UserRowSource & { calls: unknown[] } {
  const calls: unknown[] = [];
  return {
    calls,
    user: {
      async findUnique(args) {
        calls.push(args);
        return rows.find((row) => row.id === args.where.id) ?? null;
      },
    },
    membership: {
      async findMany(args) {
        calls.push(args);
        return [{ userId: "v1" }, { userId: "v2" }];
      },
    },
  };
}

describe("Prisma UserRepository", () => {
  it("looks the user up by id, selecting only id, name and each membership's org and role", async () => {
    const source = fakeSource([
      { id: "u1", name: "Olivia Organizer", memberships: [{ orgId: "org-1", role: "ORGANIZER" }] },
    ]);

    const user = await createPrismaUserRepository(source).findCurrentUser("u1");

    expect(user).toEqual({
      id: "u1",
      name: "Olivia Organizer",
      memberships: [{ orgId: "org-1", role: "ORGANIZER" }],
      orgId: "org-1",
      role: "ORGANIZER",
    });
    expect(source.calls).toEqual([
      {
        where: { id: "u1" },
        select: { id: true, name: true, memberships: { select: { orgId: true, role: true } } },
      },
    ]);
  });

  it("returns a user with no memberships with a null org and role", async () => {
    const source = fakeSource([{ id: "gh-1", name: null, memberships: [] }]);

    expect(await createPrismaUserRepository(source).findCurrentUser("gh-1")).toMatchObject({
      id: "gh-1",
      memberships: [],
      orgId: null,
      role: null,
    });
  });

  it("returns null when there is no such user", async () => {
    expect(await createPrismaUserRepository(fakeSource([])).findCurrentUser("nobody")).toBeNull();
  });

  it("lists an org's volunteer ids from VOLUNTEER memberships of that org", async () => {
    const source = fakeSource([]);

    expect(await createPrismaUserRepository(source).listVolunteerIds("org-1")).toEqual([
      "v1",
      "v2",
    ]);
    expect(source.calls).toEqual([
      {
        where: { orgId: "org-1", role: "VOLUNTEER" },
        orderBy: { userId: "asc" },
        select: { userId: true },
      },
    ]);
  });
});
