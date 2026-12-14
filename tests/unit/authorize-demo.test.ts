import { describe, expect, it } from "vitest";
import { authorizeDemo } from "@/lib/auth/authorize-demo";
import { createInMemoryUserRepository } from "@/lib/repositories/in-memory-user-repository";
import type { UserRepository } from "@/lib/repositories/user-repository";

function storedUsers(): UserRepository {
  return createInMemoryUserRepository([
    {
      id: "user-organizer",
      name: "Olivia Organizer",
      memberships: [{ orgId: "org-demo", role: "ORGANIZER" }],
    },
  ]);
}

/** Wraps the repository to record which ids were looked up. */
function spyOn(users: UserRepository): UserRepository & { lookups: string[] } {
  const lookups: string[] = [];
  return {
    lookups,
    async findCurrentUser(id) {
      lookups.push(id);
      return users.findCurrentUser(id);
    },
    listVolunteerIds: (orgId) => users.listVolunteerIds(orgId),
  };
}

describe("authorizeDemo", () => {
  it("signs in a demo account with only its id and name when demo login is on", async () => {
    const result = await authorizeDemo(
      { userId: "user-organizer" },
      { enabled: true, users: storedUsers() },
    );

    expect(result).toEqual({ id: "user-organizer", name: "Olivia Organizer" });
  });

  it("refuses every account when demo login is off, without looking anyone up", async () => {
    const users = spyOn(storedUsers());

    expect(await authorizeDemo({ userId: "user-organizer" }, { enabled: false, users })).toBeNull();
    expect(users.lookups).toEqual([]);
  });

  it.each([
    ["an unknown id", { userId: "nobody" }],
    ["a seeded user who is not a demo account", { userId: "vol-ben" }],
    ["missing credentials", {}],
    ["a bare string", "user-organizer"],
    ["null", null],
  ])("refuses %s without looking anyone up", async (_label, credentials) => {
    const users = spyOn(storedUsers());

    expect(await authorizeDemo(credentials, { enabled: true, users })).toBeNull();
    expect(users.lookups).toEqual([]);
  });

  it("refuses a demo account whose user row is missing", async () => {
    const users = createInMemoryUserRepository([]);

    expect(await authorizeDemo({ userId: "vol-ana" }, { enabled: true, users })).toBeNull();
  });
});
