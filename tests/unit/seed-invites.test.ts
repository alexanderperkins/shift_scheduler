import { describe, expect, it } from "vitest";
import { checkInvite } from "@/lib/domain/org-admin";
import { DEMO_ORG_ID } from "@/lib/repositories/seed-events";
import { DEMO_INVITE_LINKS, seedInvites } from "@/lib/repositories/seed-invites";
import { hashInviteToken } from "@/lib/orgs/invite-token";

// Between the demo's "now" and the open invites' expiry, so the open ones stay usable for the demo.
const now = new Date("2027-04-01T00:00:00.000Z");
const check = (token: string) =>
  checkInvite(seedInvites.find((i) => i.tokenHash === hashInviteToken(token)) ?? null, {
    orgId: DEMO_ORG_ID,
    now,
    memberOrgIds: [],
  });

describe("seed invites", () => {
  it("are all for the demo org, with distinct ids and token hashes", () => {
    expect(seedInvites.every((i) => i.orgId === DEMO_ORG_ID)).toBe(true);
    expect(new Set(seedInvites.map((i) => i.id)).size).toBe(seedInvites.length);
    expect(new Set(seedInvites.map((i) => i.tokenHash)).size).toBe(seedInvites.length);
  });

  it("give the demo one open volunteer link, one open organizer link, one expired and one used", () => {
    expect(check(DEMO_INVITE_LINKS.volunteer)).toBe("ok");
    expect(check(DEMO_INVITE_LINKS.organizer)).toBe("ok");
    expect(check(DEMO_INVITE_LINKS.expired)).toBe("expired");
    expect(check(DEMO_INVITE_LINKS.used)).toBe("used");
  });

  it("give the open links their roles", () => {
    const role = (token: string) =>
      seedInvites.find((i) => i.tokenHash === hashInviteToken(token))?.role;
    expect(role(DEMO_INVITE_LINKS.volunteer)).toBe("VOLUNTEER");
    expect(role(DEMO_INVITE_LINKS.organizer)).toBe("ORGANIZER");
  });
});
