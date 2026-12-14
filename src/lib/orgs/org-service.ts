import type { FieldErrors } from "@/lib/domain/field-parsing";
import {
  checkInvite,
  checkMemberChange,
  inviteExpiry,
  isOrgAdmin,
  parseRole,
  validateOrgInput,
  type InviteCheck,
  type InviteRecord,
  type OrgInputRaw,
  type OrgEventSummary,
  type OrgMember,
  summarizeOrgEvents,
} from "@/lib/domain/org-admin";
import type { CurrentUser, Role } from "@/lib/domain/permissions";
import { INVITE_TOKEN_MAX_LENGTH, hashInviteToken } from "@/lib/orgs/invite-token";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { OrgRepository, OrgSummary } from "@/lib/repositories/org-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

/** Everything the org admin flows need, injected so tests can pass an in-memory repository, a clock and tokens. */
export type OrgDeps = {
  readonly user: CurrentUser | null;
  readonly orgs: OrgRepository;
  readonly now: () => Date;
  readonly newToken: () => string;
};

type Forbidden = { readonly status: "forbidden" };
type NotFound = { readonly status: "not-found" };
type RoleErrors = FieldErrors<"role">;

const FORBIDDEN: Forbidden = { status: "forbidden" };
const NOT_FOUND: NotFound = { status: "not-found" };
const BAD_ROLE = { status: "invalid", errors: { role: "Choose a role." } } as const;
/** A slug gets a numeric suffix when taken; past this many tries the create gives up. */
const SLUG_ATTEMPTS = 50;

export type CreateOrgResult =
  | { readonly status: "saved"; readonly id: string }
  | { readonly status: "invalid"; readonly errors: FieldErrors<"name"> }
  | Forbidden;

export type CreateInviteResult =
  | {
      readonly status: "saved";
      /** The raw token, shown to the admin once. Only its hash is stored. */
      readonly token: string;
      readonly role: Role;
      readonly expiresAt: string;
    }
  | { readonly status: "invalid"; readonly errors: RoleErrors }
  | Forbidden;

export type RedeemInviteResult =
  | { readonly status: "joined"; readonly orgId: string; readonly role: Role }
  | { readonly status: "rejected"; readonly reason: Exclude<InviteCheck, "ok"> }
  | Forbidden;

export type InvitePreview = {
  readonly check: InviteCheck;
  /** Only set for a link whose org matches its invite, so a wrong link names no org. */
  readonly orgName: string | null;
  readonly role: Role | null;
};

export type OrgAdminView =
  | {
      readonly status: "ok";
      readonly org: OrgSummary;
      readonly members: readonly OrgMember[];
      readonly invites: readonly InviteRecord[];
    }
  | Forbidden
  | NotFound;

export type MemberChangeResult =
  | { readonly status: "saved" }
  | { readonly status: "last-admin" }
  | { readonly status: "invalid"; readonly errors: RoleErrors }
  | Forbidden
  | NotFound;

/** The org id from untrusted input, when the user is an admin of it; otherwise null. */
function adminOrgId(deps: OrgDeps, orgId: unknown): string | null {
  return typeof orgId === "string" && isOrgAdmin(deps.user, orgId) ? orgId : null;
}

async function freeSlug(orgs: OrgRepository, base: string): Promise<string | null> {
  for (let n = 1; n <= SLUG_ATTEMPTS; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await orgs.slugExists(slug))) return slug;
  }
  return null;
}

/** Creates an org with the signed-in user as its ORG_ADMIN. */
export async function createOrg(deps: OrgDeps, raw: OrgInputRaw): Promise<CreateOrgResult> {
  if (!deps.user) return FORBIDDEN;
  const input = validateOrgInput(raw);
  if (!input.ok) return { status: "invalid", errors: input.errors };
  const slug = await freeSlug(deps.orgs, input.value.slug);
  if (slug === null) {
    return { status: "invalid", errors: { name: "That name is taken. Try another." } };
  }
  const org = await deps.orgs.createWithAdmin({ ...input.value, slug }, deps.user.id);
  return { status: "saved", id: org.id };
}

/** Creates a single-use invite link for `orgId` with `role`. Admins of that org only. */
export async function createInvite(
  deps: OrgDeps,
  orgId: unknown,
  rawRole: unknown,
): Promise<CreateInviteResult> {
  const id = adminOrgId(deps, orgId);
  if (id === null || !deps.user) return FORBIDDEN;
  const role = parseRole(rawRole);
  if (role === null) return BAD_ROLE;
  const token = deps.newToken();
  const invite = await deps.orgs.createInvite({
    orgId: id,
    role,
    tokenHash: hashInviteToken(token),
    expiresAt: inviteExpiry(deps.now()),
    createdById: deps.user.id,
  });
  return { status: "saved", token, role: invite.role, expiresAt: invite.expiresAt };
}

async function findInvite(deps: OrgDeps, token: unknown): Promise<InviteRecord | null> {
  if (typeof token !== "string" || token === "" || token.length > INVITE_TOKEN_MAX_LENGTH) {
    return null;
  }
  return deps.orgs.findInviteByTokenHash(hashInviteToken(token));
}

function checkFor(deps: OrgDeps, invite: InviteRecord | null, orgId: unknown): InviteCheck {
  return checkInvite(invite, {
    orgId: typeof orgId === "string" ? orgId : "",
    now: deps.now(),
    memberOrgIds: deps.user?.memberships.map((m) => m.orgId) ?? [],
  });
}

/** What the join page shows for a link, without using the invite. */
export async function previewInvite(
  deps: OrgDeps,
  orgId: unknown,
  token: unknown,
): Promise<InvitePreview> {
  const invite = await findInvite(deps, token);
  const check = checkFor(deps, invite, orgId);
  if (!invite || check === "not-found" || check === "wrong-org") {
    return { check, orgName: null, role: null };
  }
  const org = await deps.orgs.get(invite.orgId);
  return { check, orgName: org?.name ?? null, role: invite.role };
}

/** Joins the signed-in user to the invite's org with its role, using up the invite. */
export async function redeemInvite(
  deps: OrgDeps,
  orgId: unknown,
  token: unknown,
): Promise<RedeemInviteResult> {
  if (!deps.user) return FORBIDDEN;
  const invite = await findInvite(deps, token);
  const check = checkFor(deps, invite, orgId);
  if (check !== "ok" || !invite) {
    return { status: "rejected", reason: check === "ok" ? "not-found" : check };
  }
  // The repository only redeems an unused invite, so two users racing for one link can't both join.
  const redeemed = await deps.orgs.redeemInvite(invite.id, deps.user.id, deps.now());
  if (!redeemed) return { status: "rejected", reason: "used" };
  return { status: "joined", orgId: invite.orgId, role: invite.role };
}

/** Checks the admin, the member and the last-admin rule, then applies the change. */
async function changeMember(
  deps: OrgDeps,
  orgId: unknown,
  userId: unknown,
  newRole: Role | null,
  apply: (orgId: string, userId: string) => Promise<void>,
): Promise<MemberChangeResult> {
  const id = adminOrgId(deps, orgId);
  if (id === null) return FORBIDDEN;
  if (typeof userId !== "string") return NOT_FOUND;
  const check = checkMemberChange(await deps.orgs.listMembers(id), userId, newRole);
  if (check === "not-member") return NOT_FOUND;
  if (check === "last-admin") return { status: "last-admin" };
  await apply(id, userId);
  return { status: "saved" };
}

/** Promotes or demotes a member. The org always keeps at least one admin. */
export async function changeMemberRole(
  deps: OrgDeps,
  orgId: unknown,
  userId: unknown,
  rawRole: unknown,
): Promise<MemberChangeResult> {
  if (adminOrgId(deps, orgId) === null) return FORBIDDEN;
  const role = parseRole(rawRole);
  if (role === null) return BAD_ROLE;
  return changeMember(deps, orgId, userId, role, (o, u) => deps.orgs.setRole(o, u, role));
}

/** Removes a member from the org. The last admin can't be removed. */
export async function removeMember(
  deps: OrgDeps,
  orgId: unknown,
  userId: unknown,
): Promise<MemberChangeResult> {
  return changeMember(deps, orgId, userId, null, (o, u) => deps.orgs.removeMember(o, u));
}

/** The org page also reads the org's events and the shifts, to show each event's next shift. */
export type OrgPageDeps = OrgDeps & {
  readonly events: Pick<EventRepository, "listByOrg">;
  readonly shifts: Pick<ShiftRepository, "listAll">;
};

export type OrgPage =
  | {
      readonly status: "ok";
      readonly org: OrgSummary;
      /** The signed-in user's role in this org. */
      readonly role: Role;
      readonly events: readonly OrgEventSummary[];
      /** Names and roles only: no emails or other details. */
      readonly members: readonly OrgMember[];
      /** Open invites; empty unless the user is an org admin. */
      readonly invites: readonly InviteRecord[];
      readonly canManageMembers: boolean;
      readonly canManageEvents: boolean;
    }
  | Forbidden
  | NotFound;

/**
 * The org page: any member sees the org's events and members. Only org admins get the open invites
 * and may manage members; organizers and admins may manage events. Non-members get nothing.
 */
export async function loadOrgPage(deps: OrgPageDeps, orgId: unknown): Promise<OrgPage> {
  if (typeof orgId !== "string") return FORBIDDEN;
  const role = deps.user?.memberships.find((m) => m.orgId === orgId)?.role;
  if (!role) return FORBIDDEN;
  const org = await deps.orgs.get(orgId);
  if (!org) return NOT_FOUND;
  const isAdmin = role === "ORG_ADMIN";
  const now = deps.now();
  const [events, shifts, members, invites] = await Promise.all([
    deps.events.listByOrg(orgId),
    deps.shifts.listAll(),
    deps.orgs.listMembers(orgId),
    isAdmin ? deps.orgs.listOpenInvites(orgId, now) : Promise.resolve([]),
  ]);
  return {
    status: "ok",
    org,
    role,
    events: summarizeOrgEvents(events, shifts, now),
    members,
    invites,
    canManageMembers: isAdmin,
    canManageEvents: role === "ORG_ADMIN" || role === "ORGANIZER",
  };
}
