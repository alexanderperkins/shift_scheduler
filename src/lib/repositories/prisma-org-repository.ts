import type { Prisma } from "@/generated/prisma/client";
import { checkMemberChange, sortMembers, type InviteRecord } from "@/lib/domain/org-admin";
import type { Role } from "@/lib/domain/permissions";
import type { OrgRepository, OrgSummary, RedeemOutcome } from "@/lib/repositories/org-repository";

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
    createMany(args: {
      data: { userId: string; orgId: string; role: Role }[];
      skipDuplicates: true;
    }): Promise<{ count: number }>;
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
  /** Tagged-template raw query (parameterized by Prisma), used only to lock a row. */
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
  $transaction<T>(fn: (tx: Omit<OrgRowSource, "$transaction">) => Promise<T>): Promise<T>;
}

/** Thrown inside the redeem transaction to roll back the claim when the user is already a member. */
class AlreadyMember extends Error {}

function toMembers(rows: MemberRow[]) {
  return sortMembers(
    rows.map((row) => ({
      userId: row.userId,
      name: row.user.name ?? "Unnamed user",
      role: row.role,
    })),
  );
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
      return toMembers(await db.membership.findMany({ where: { orgId }, select: memberSelect }));
    },
    async changeMember(orgId, userId, newRole) {
      return db.$transaction(async (tx) => {
        // Lock the org row so concurrent member changes in this org run one after another, and
        // each sees the admins the previous one left.
        await tx.$queryRaw`SELECT "id" FROM "Org" WHERE "id" = ${orgId} FOR UPDATE`;
        const members = toMembers(
          await tx.membership.findMany({ where: { orgId }, select: memberSelect }),
        );
        const check = checkMemberChange(members, userId, newRole);
        if (check !== "ok") return check;
        const where = { userId_orgId: { userId, orgId } };
        if (newRole === null) await tx.membership.delete({ where });
        else await tx.membership.update({ where, data: { role: newRole } });
        return "ok";
      });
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
    async redeemInvite(inviteId, userId, now): Promise<RedeemOutcome> {
      try {
        return await db.$transaction(async (tx): Promise<RedeemOutcome> => {
          // Claim the invite first: only one transaction can flip usedAt from null.
          const claimed = await tx.invite.updateMany({
            where: { id: inviteId, usedAt: null },
            data: { usedAt: now, usedById: userId },
          });
          if (claimed.count === 0) return "used";
          const invite = await tx.invite.findUnique({
            where: { id: inviteId },
            select: redeemSelect,
          });
          if (!invite) return "used";
          // Skip instead of failing on the unique (user, org) key if they joined in parallel.
          const added = await tx.membership.createMany({
            data: [{ userId, orgId: invite.orgId, role: invite.role }],
            skipDuplicates: true,
          });
          // Throwing rolls the claim back, so the link stays usable for someone else.
          if (added.count === 0) throw new AlreadyMember();
          return "joined";
        });
      } catch (error) {
        if (error instanceof AlreadyMember) return "already-member";
        throw error;
      }
    },
  };
}
