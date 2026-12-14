import type { FieldErrors } from "@/lib/domain/field-parsing";
import type { CurrentUser, Role } from "@/lib/domain/permissions";

// Org admin rules (issue #20): creating an org, checking invite links, and keeping at least one admin.
// Pure functions: no I/O, no clock (callers pass `now`).

export const ORG_NAME_LIMIT = 80;
export const ORG_SLUG_LIMIT = 60;

/** Invite links stop working seven days after they are created. */
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Untrusted org fields from a form or action. */
export type OrgInputRaw = { readonly name?: unknown };

export type OrgInput = { readonly name: string; readonly slug: string };

export type OrgInputResult =
  | { readonly ok: true; readonly value: OrgInput }
  | { readonly ok: false; readonly errors: FieldErrors<"name"> };

/** An invite as stored. Only a hash of its token is stored, so the token itself is not part of it. */
export type InviteRecord = {
  readonly id: string;
  readonly orgId: string;
  readonly role: Role;
  /** ISO 8601 UTC. The invite stops working at this instant. */
  readonly expiresAt: string;
  /** ISO 8601 UTC, or null while the invite is unused. Invites are single-use. */
  readonly usedAt: string | null;
};

export type InviteCheck = "ok" | "not-found" | "wrong-org" | "used" | "expired" | "already-member";

/** A member as the admin page lists them. */
export type OrgMember = { readonly userId: string; readonly name: string; readonly role: Role };

export type MemberChangeCheck = "ok" | "not-member" | "last-admin";

/** Every role, highest first. */
export const ROLES: readonly Role[] = ["ORG_ADMIN", "ORGANIZER", "VOLUNTEER"];

/** The role named by untrusted input, or null when it is not one of the schema roles. */
export function parseRole(input: unknown): Role | null {
  return ROLES.find((role) => role === input) ?? null;
}

/** A lowercase URL slug: ASCII letters and digits joined by single dashes, at most 60 characters. */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, ORG_SLUG_LIMIT)
    .replace(/^-+|-+$/g, "");
}

/** Validates a new org's name at the boundary and derives its slug. Never mutates `raw`. */
export function validateOrgInput(raw: OrgInputRaw): OrgInputResult {
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (name === "") return { ok: false, errors: { name: "Organization name is required." } };
  if (name.length > ORG_NAME_LIMIT) {
    return {
      ok: false,
      errors: { name: `Organization name must be ${ORG_NAME_LIMIT} characters or fewer.` },
    };
  }
  const slug = slugify(name);
  if (slug === "") {
    return { ok: false, errors: { name: "Organization name must contain a letter or digit." } };
  }
  return { ok: true, value: { name, slug } };
}

/** When an invite created at `now` expires, as ISO 8601 UTC. */
export function inviteExpiry(now: Date): string {
  return new Date(now.getTime() + INVITE_TTL_MS).toISOString();
}

/**
 * Whether an invite can be redeemed through a link for `orgId` by a user who belongs to `memberOrgIds`.
 * A wrong org is reported first, so a link for another org reveals nothing about the invite.
 */
export function checkInvite(
  invite: InviteRecord | null,
  context: { readonly orgId: string; readonly now: Date; readonly memberOrgIds: readonly string[] },
): InviteCheck {
  if (!invite) return "not-found";
  if (invite.orgId !== context.orgId) return "wrong-org";
  if (invite.usedAt !== null) return "used";
  if (Date.parse(invite.expiresAt) <= context.now.getTime()) return "expired";
  if (context.memberOrgIds.includes(invite.orgId)) return "already-member";
  return "ok";
}

/**
 * Whether `userId` can be given `newRole`, or removed when `newRole` is null,
 * without leaving the org with no admin.
 */
export function checkMemberChange(
  members: readonly OrgMember[],
  userId: string,
  newRole: Role | null,
): MemberChangeCheck {
  const target = members.find((m) => m.userId === userId);
  if (!target) return "not-member";
  if (target.role !== "ORG_ADMIN" || newRole === "ORG_ADMIN") return "ok";
  const admins = members.filter((m) => m.role === "ORG_ADMIN").length;
  return admins > 1 ? "ok" : "last-admin";
}

/** True when `user` is an org admin of `orgId`. Signed-out visitors (null) never are. */
export function isOrgAdmin(user: CurrentUser | null, orgId: string): boolean {
  return user?.memberships.some((m) => m.orgId === orgId && m.role === "ORG_ADMIN") ?? false;
}

const ROLE_ORDER: Readonly<Record<Role, number>> = { ORG_ADMIN: 0, ORGANIZER: 1, VOLUNTEER: 2 };

/** Members admins first, then organizers, then volunteers, each by name and then id. Returns a new array. */
export function sortMembers(members: readonly OrgMember[]): OrgMember[] {
  return [...members].sort(
    (a, b) =>
      ROLE_ORDER[a.role] - ROLE_ORDER[b.role] ||
      a.name.localeCompare(b.name) ||
      a.userId.localeCompare(b.userId),
  );
}

/** An event as the org page lists it: when its next shift starts, and how many shifts are still ahead. */
export type OrgEventSummary = {
  readonly id: string;
  readonly name: string;
  /** Start of the next non-cancelled shift that hasn't ended, or null when none is left. */
  readonly nextStart: string | null;
  readonly upcomingShiftCount: number;
};

/**
 * The org's events for its org page: events with shifts ahead first, soonest first, then the rest by
 * name. Cancelled shifts and shifts that ended at or before `now` don't count.
 */
export function summarizeOrgEvents(
  events: readonly { readonly id: string; readonly name: string }[],
  shifts: readonly {
    readonly eventId: string;
    readonly start: string;
    readonly end: string;
    readonly cancelled: boolean;
  }[],
  now: Date,
): OrgEventSummary[] {
  const nowMs = now.getTime();
  const upcoming = shifts.filter((s) => !s.cancelled && Date.parse(s.end) > nowMs);
  return events
    .map((event) => {
      const own = upcoming.filter((s) => s.eventId === event.id);
      const next = own.reduce<string | null>(
        (min, s) => (min === null || Date.parse(s.start) < Date.parse(min) ? s.start : min),
        null,
      );
      return { id: event.id, name: event.name, nextStart: next, upcomingShiftCount: own.length };
    })
    .sort((a, b) => {
      if (a.nextStart && b.nextStart) {
        return Date.parse(a.nextStart) - Date.parse(b.nextStart) || a.name.localeCompare(b.name);
      }
      if (a.nextStart || b.nextStart) return a.nextStart ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}
