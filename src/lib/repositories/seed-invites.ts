import type { InviteRecord } from "@/lib/domain/org-admin";
import { hashInviteToken } from "@/lib/orgs/invite-token";
import { DEMO_ORG_ID } from "@/lib/repositories/seed-events";

/** An invite as seeded: its token hash and creator are stored alongside the record. */
export type SeedInvite = InviteRecord & {
  readonly tokenHash: string;
  readonly createdById: string;
};

/**
 * Fixed tokens for the demo invite links (#20), so the demo can open them at
 * `/orgs/org-demo/join/<token>`. They are public by design, like the demo sign-in: fake data only.
 */
export const DEMO_INVITE_LINKS = {
  volunteer: "demo-join-as-volunteer",
  organizer: "demo-join-as-organizer",
  expired: "demo-expired-invite",
  used: "demo-used-invite",
} as const;

const invite = (
  id: string,
  token: string,
  fields: Pick<InviteRecord, "role" | "expiresAt" | "usedAt">,
): SeedInvite => ({
  id,
  orgId: DEMO_ORG_ID,
  tokenHash: hashInviteToken(token),
  createdById: "user-admin",
  ...fields,
});

/** Demo invites to the demo org: two open links, one expired and one already used. prisma/seed.ts upserts these. */
export const seedInvites: readonly SeedInvite[] = [
  invite("invite-demo-volunteer", DEMO_INVITE_LINKS.volunteer, {
    role: "VOLUNTEER",
    expiresAt: "2027-12-31T00:00:00.000Z",
    usedAt: null,
  }),
  invite("invite-demo-organizer", DEMO_INVITE_LINKS.organizer, {
    role: "ORGANIZER",
    expiresAt: "2027-12-31T00:00:00.000Z",
    usedAt: null,
  }),
  invite("invite-demo-expired", DEMO_INVITE_LINKS.expired, {
    role: "VOLUNTEER",
    expiresAt: "2026-12-01T00:00:00.000Z",
    usedAt: null,
  }),
  invite("invite-demo-used", DEMO_INVITE_LINKS.used, {
    role: "ORGANIZER",
    expiresAt: "2027-12-31T00:00:00.000Z",
    usedAt: "2026-12-10T15:00:00.000Z",
  }),
];
