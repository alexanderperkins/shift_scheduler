import { checkMemberChange, sortMembers, type InviteRecord } from "@/lib/domain/org-admin";
import {
  toCurrentUser,
  type Membership,
  type Role,
  type UserRecord,
} from "@/lib/domain/permissions";
import type { OrgRepository, OrgSummary } from "@/lib/repositories/org-repository";
import type { UserRepository } from "@/lib/repositories/user-repository";

/** The in-memory repository also hands out a user's memberships, so the user repository can read them. */
export type InMemoryOrgRepository = OrgRepository & {
  membershipsOf(userId: string): Membership[];
};

type StoredInvite = InviteRecord & { readonly tokenHash: string; readonly createdById: string };

const UNNAMED = "Unnamed user";

/**
 * Orgs, memberships and invites in memory, for tests and no-database runs.
 * Memberships start from the seed users' and live here from then on.
 */
export function createInMemoryOrgRepository(
  seedOrgs: readonly OrgSummary[],
  seedUsers: readonly UserRecord[],
  seedInvites: readonly StoredInvite[] = [],
): InMemoryOrgRepository {
  const orgs = new Map(seedOrgs.map((org) => [org.id, org]));
  const names = new Map(seedUsers.map((user) => [user.id, user.name ?? UNNAMED]));
  // Keyed by `${orgId}/${userId}`.
  const memberships = new Map<string, { orgId: string; userId: string; role: Role }>();
  const invites = new Map(seedInvites.map((invite) => [invite.id, invite]));
  let nextId = 1;

  const key = (orgId: string, userId: string) => `${orgId}/${userId}`;
  const addMember = (orgId: string, userId: string, role: Role) =>
    memberships.set(key(orgId, userId), { orgId, userId, role });

  for (const user of seedUsers) {
    for (const m of user.memberships) addMember(m.orgId, user.id, m.role);
  }

  const listMembersNow = (orgId: string) =>
    sortMembers(
      [...memberships.values()]
        .filter((m) => m.orgId === orgId)
        .map((m) => ({ userId: m.userId, name: names.get(m.userId) ?? UNNAMED, role: m.role })),
    );

  function toRecord(invite: StoredInvite): InviteRecord {
    const { id, orgId, role, expiresAt, usedAt } = invite;
    return { id, orgId, role, expiresAt, usedAt };
  }

  return {
    async slugExists(slug) {
      return [...orgs.values()].some((org) => org.slug === slug);
    },
    async createWithAdmin(input, adminUserId) {
      const org = { id: `org-${nextId++}`, name: input.name, slug: input.slug };
      orgs.set(org.id, org);
      addMember(org.id, adminUserId, "ORG_ADMIN");
      return org;
    },
    async get(orgId) {
      return orgs.get(orgId) ?? null;
    },
    async listMembers(orgId) {
      return listMembersNow(orgId);
    },
    async changeMember(orgId, userId, newRole) {
      // No await between the check and the write, so no other change can slip in between.
      const check = checkMemberChange(listMembersNow(orgId), userId, newRole);
      if (check !== "ok") return check;
      if (newRole === null) memberships.delete(key(orgId, userId));
      else addMember(orgId, userId, newRole);
      return "ok";
    },
    async createInvite(input) {
      const invite: StoredInvite = { id: `invite-${nextId++}`, ...input, usedAt: null };
      invites.set(invite.id, invite);
      return toRecord(invite);
    },
    async findInviteByTokenHash(tokenHash) {
      const invite = [...invites.values()].find((i) => i.tokenHash === tokenHash);
      return invite ? toRecord(invite) : null;
    },
    async listOpenInvites(orgId, now) {
      return [...invites.values()]
        .filter(
          (i) => i.orgId === orgId && i.usedAt === null && Date.parse(i.expiresAt) > now.getTime(),
        )
        .sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt))
        .map(toRecord);
    },
    async redeemInvite(inviteId, userId, now) {
      const invite = invites.get(inviteId);
      if (!invite || invite.usedAt !== null) return "used";
      if (memberships.has(key(invite.orgId, userId))) return "already-member";
      invites.set(inviteId, { ...invite, usedAt: now.toISOString() });
      addMember(invite.orgId, userId, invite.role);
      return "joined";
    },
    membershipsOf(userId) {
      return [...memberships.values()]
        .filter((m) => m.userId === userId)
        .map(({ orgId, role }) => ({ orgId, role }));
    },
  };
}

/**
 * Wraps the in-memory user repository so memberships come from the org repository,
 * and orgs created or joined without a database show up for the signed-in user.
 */
export function withInMemoryMemberships(
  users: UserRepository,
  orgs: InMemoryOrgRepository,
): UserRepository {
  return {
    async findCurrentUser(id) {
      const user = await users.findCurrentUser(id);
      return user ? toCurrentUser({ ...user, memberships: orgs.membershipsOf(id) }) : null;
    },
    async listVolunteerIds(orgId) {
      const members = await orgs.listMembers(orgId);
      return members
        .filter((m) => m.role === "VOLUNTEER")
        .map((m) => m.userId)
        .sort();
    },
  };
}
