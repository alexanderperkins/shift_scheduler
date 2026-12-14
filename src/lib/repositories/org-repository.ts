import type { InviteRecord, OrgInput, OrgMember } from "@/lib/domain/org-admin";
import type { Role } from "@/lib/domain/permissions";

export type OrgSummary = { readonly id: string; readonly name: string; readonly slug: string };

/** A new invite as stored: a hash of the token, never the token itself. */
export type NewInvite = {
  readonly orgId: string;
  readonly role: Role;
  readonly tokenHash: string;
  /** ISO 8601 UTC. */
  readonly expiresAt: string;
  readonly createdById: string;
};

/** Data-access boundary for orgs, memberships and invites (issue #20). Roles are checked by the caller. */
export interface OrgRepository {
  slugExists(slug: string): Promise<boolean>;
  /** Creates the org with `adminUserId` as its first ORG_ADMIN, in one write. */
  createWithAdmin(input: OrgInput, adminUserId: string): Promise<OrgSummary>;
  get(orgId: string): Promise<OrgSummary | null>;
  /** The org's members, admins first, then organizers, then volunteers, each by name. */
  listMembers(orgId: string): Promise<OrgMember[]>;
  setRole(orgId: string, userId: string, role: Role): Promise<void>;
  removeMember(orgId: string, userId: string): Promise<void>;
  createInvite(input: NewInvite): Promise<InviteRecord>;
  findInviteByTokenHash(tokenHash: string): Promise<InviteRecord | null>;
  /** Unused invites that have not expired at `now`, soonest to expire first. */
  listOpenInvites(orgId: string, now: Date): Promise<InviteRecord[]>;
  /**
   * Marks the invite used by `userId` and adds them to its org with its role, atomically.
   * False when the invite is unknown or was already used, in which case nothing changes.
   */
  redeemInvite(inviteId: string, userId: string, now: Date): Promise<boolean>;
}
