import type { Prisma } from "@/generated/prisma/client";
import { sortMembers, type InviteRecord } from "@/lib/domain/org-admin";
import type { Role } from "@/lib/domain/permissions";
import type { OrgRepository, OrgSummary } from "@/lib/repositories/org-repository";

/** The columns read from `Invite`. The token hash is written and matched, never read back. */
export type InviteRow = {
  id: string;
  orgId: string;
  role: Role;
  expiresAt: Date;
  usedAt: Date | null;
};

/** A membership with only the member's name: no email or image. */
export type MemberRow = { userId: string; role: Role; user: { name: string | null } };

const orgSelect = { id: true, name: true, slug: true } satisfies Prisma.OrgSelect;
const inviteSelect = {
  id: true,
  orgId: true,
  role: true,
  expiresAt: true,
  usedAt: true,
} satisfies Prisma.InviteSelect;
const memberSelect = {
  userId: true,
  role: true,
  user: { select: { name: true } },
} satisfies Prisma.MembershipSelect;
const redeemSelect = { orgId: true, role: true } satisfies Prisma.InviteSelect;

type MembershipKey = { userId_orgId: { userId: string; orgId: string } };

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface OrgRowSource {
  org: {
    findUnique(args: {
      where: { id: string };
      select: typeof orgSelect;
    }): Promise<OrgSummary | null>;
    count(args: { where: { slug: string } }): Promise<number>;
    create(args: {
      data: {
        name: string;
        slug: string;
        memberships: { create: { userId: string; role: Role } };
      };
      select: typeof orgSelect;
    }): Promise<OrgSummary>;
  };
  membership: {
    findMany(args: { where: { orgId: string }; select: typeof memberSelect }): Promise<MemberRow[]>;
    update(args: { where: MembershipKey; data: { role: Role } }): Promise<unknown>;
    delete(args: { where: MembershipKey }): Promise<unknown>;
    create(args: { data: { userId: string; orgId: string; role: Role } }): Promise<unknown>;
  };
  invite: {
    create(args: {
      data: {
        orgId: string;
        role: Role;
        tokenHash: string;
        expiresAt: Date;
        createdById: string;
      };
      select: typeof inviteSelect;
    }): Promise<InviteRow>;
    findUnique(
      args:
        | { where: { tokenHash: string }; select: typeof inviteSelect }
        | { where: { id: string }; select: typeof redeemSelect },
    ): Promise<InviteRow | null>;
    findMany(args: {
      where: { orgId: string; usedAt: null; expiresAt: { gt: Date } };
      orderBy: { expiresAt: "asc" };
      select: typeof inviteSelect;
    }): Promise<InviteRow[]>;
    updateMany(args: {
      where: { id: string; usedAt: null };
      data: { usedAt: Date; usedById: string };
    }): Promise<{ count: number }>;
  };
  $transaction<T>(fn: (tx: Omit<OrgRowSource, "$transaction">) => Promise<T>): Promise<T>;
}

function toInvite(row: InviteRow): InviteRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    role: row.role,
    expiresAt: row.expiresAt.toISOString(),
    usedAt: row.usedAt ? row.usedAt.toISOString() : null,
  };
}

export function createPrismaOrgRepository(db: OrgRowSource): OrgRepository {
  return {
    async slugExists(slug) {
      return (await db.org.count({ where: { slug } })) > 0;
    },
    async createWithAdmin(input, adminUserId) {
      return db.org.create({
        data: {
          name: input.name,
          slug: input.slug,
          memberships: { create: { userId: adminUserId, role: "ORG_ADMIN" } },
        },
        select: orgSelect,
      });
    },
    async get(orgId) {
      return db.org.findUnique({ where: { id: orgId }, select: orgSelect });
    },
    async listMembers(orgId) {
      const rows = await db.membership.findMany({ where: { orgId }, select: memberSelect });
      return sortMembers(
        rows.map((row) => ({
          userId: row.userId,
          name: row.user.name ?? "Unnamed user",
          role: row.role,
        })),
      );
    },
    async setRole(orgId, userId, role) {
      await db.membership.update({ where: { userId_orgId: { userId, orgId } }, data: { role } });
    },
    async removeMember(orgId, userId) {
      await db.membership.delete({ where: { userId_orgId: { userId, orgId } } });
    },
    async createInvite(input) {
      const row = await db.invite.create({
        data: { ...input, expiresAt: new Date(input.expiresAt) },
        select: inviteSelect,
      });
      return toInvite(row);
    },
    async findInviteByTokenHash(tokenHash) {
      const row = await db.invite.findUnique({ where: { tokenHash }, select: inviteSelect });
      return row ? toInvite(row) : null;
    },
    async listOpenInvites(orgId, now) {
      const rows = await db.invite.findMany({
        where: { orgId, usedAt: null, expiresAt: { gt: now } },
        orderBy: { expiresAt: "asc" },
        select: inviteSelect,
      });
      return rows.map(toInvite);
    },
    async redeemInvite(inviteId, userId, now) {
      return db.$transaction(async (tx) => {
        // Claim the invite first: only one transaction can flip usedAt from null.
        const claimed = await tx.invite.updateMany({
          where: { id: inviteId, usedAt: null },
          data: { usedAt: now, usedById: userId },
        });
        if (claimed.count === 0) return false;
        const invite = await tx.invite.findUnique({
          where: { id: inviteId },
          select: redeemSelect,
        });
        if (!invite) return false;
        await tx.membership.create({ data: { userId, orgId: invite.orgId, role: invite.role } });
        return true;
      });
    },
  };
}
