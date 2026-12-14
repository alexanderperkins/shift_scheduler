import type { CurrentUser } from "@/lib/domain/permissions";

/** Data-access boundary for users. In-memory for tests and no-DB runs; Prisma when DATABASE_URL is set. */
export interface UserRepository {
  /** The user with their memberships (read fresh on every call), or null when there is no such user. */
  findCurrentUser(id: string): Promise<CurrentUser | null>;
  /** Ids of the users with a VOLUNTEER membership in `orgId`, sorted. Used to scope availability reads to one org. */
  listVolunteerIds(orgId: string): Promise<string[]>;
}
