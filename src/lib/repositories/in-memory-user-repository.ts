import { toCurrentUser, type UserRecord } from "@/lib/domain/permissions";
import type { UserRepository } from "@/lib/repositories/user-repository";

export function createInMemoryUserRepository(seed: readonly UserRecord[]): UserRepository {
  const users = new Map(seed.map((user) => [user.id, user]));

  return {
    async findCurrentUser(id) {
      const user = users.get(id);
      return user ? toCurrentUser(user) : null;
    },
    async listVolunteerIds(orgId) {
      return [...users.values()]
        .filter((u) => u.memberships.some((m) => m.orgId === orgId && m.role === "VOLUNTEER"))
        .map((u) => u.id)
        .sort();
    },
  };
}
