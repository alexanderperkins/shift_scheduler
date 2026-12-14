import type { Prisma } from "@/generated/prisma/client";
import { toCurrentUser, type Role } from "@/lib/domain/permissions";
import type { UserRepository } from "@/lib/repositories/user-repository";

/** The columns this repository reads: the user's id and name, and each membership's org and role. No email or image. */
export type UserRow = {
  id: string;
  name: string | null;
  memberships: { orgId: string; role: Role }[];
};

const select = {
  id: true,
  name: true,
  memberships: { select: { orgId: true, role: true } },
} satisfies Prisma.UserSelect;

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface UserRowSource {
  user: {
    findUnique(args: { where: { id: string }; select: typeof select }): Promise<UserRow | null>;
  };
  membership: {
    findMany(args: {
      where: { orgId: string; role: "VOLUNTEER" };
      orderBy: { userId: "asc" };
      select: { userId: true };
    }): Promise<{ userId: string }[]>;
  };
}

export function createPrismaUserRepository(db: UserRowSource): UserRepository {
  return {
    async findCurrentUser(id) {
      const row = await db.user.findUnique({ where: { id }, select });
      return row ? toCurrentUser(row) : null;
    },
    async listVolunteerIds(orgId) {
      const rows = await db.membership.findMany({
        where: { orgId, role: "VOLUNTEER" },
        orderBy: { userId: "asc" },
        select: { userId: true },
      });
      return rows.map((row) => row.userId);
    },
  };
}
