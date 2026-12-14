import { describe, expect, it } from "vitest";
import {
  INVITE_TTL_MS,
  checkInvite,
  checkMemberChange,
  inviteExpiry,
  isOrgAdmin,
  parseRole,
  slugify,
  validateOrgInput,
  type InviteRecord,
  type OrgMember,
  summarizeOrgEvents,
} from "@/lib/domain/org-admin";

const now = new Date("2026-12-14T12:00:00.000Z");

function invite(overrides: Partial<InviteRecord> = {}): InviteRecord {
  return {
    id: "inv-1",
    orgId: "org-a",
    role: "ORGANIZER",
    expiresAt: "2026-12-20T12:00:00.000Z",
    usedAt: null,
    ...overrides,
  };
}

const admin: OrgMember = { userId: "u-admin", name: "Avery", role: "ORG_ADMIN" };
const organizer: OrgMember = { userId: "u-org", name: "Olivia", role: "ORGANIZER" };
const volunteer: OrgMember = { userId: "u-vol", name: "Ana", role: "VOLUNTEER" };

describe("validateOrgInput", () => {
  it("accepts a trimmed name and derives a URL slug from it", () => {
    expect(validateOrgInput({ name: "  Campus Food Bank!  " })).toEqual({
      ok: true,
      value: { name: "Campus Food Bank!", slug: "campus-food-bank" },
    });
  });

  it("requires a name", () => {
    expect(validateOrgInput({ name: "   " })).toEqual({
      ok: false,
      errors: { name: "Organization name is required." },
    });
    expect(validateOrgInput({})).toMatchObject({ ok: false });
  });

  it("rejects a non-string name", () => {
    expect(validateOrgInput({ name: 42 })).toMatchObject({ ok: false });
  });

  it("rejects a name over 80 characters and accepts exactly 80", () => {
    expect(validateOrgInput({ name: "a".repeat(81) })).toEqual({
      ok: false,
      errors: { name: "Organization name must be 80 characters or fewer." },
    });
    expect(validateOrgInput({ name: "a".repeat(80) })).toMatchObject({ ok: true });
  });

  it("rejects a name with no letters or digits, since it has no usable slug", () => {
    expect(validateOrgInput({ name: "!!!" })).toEqual({
      ok: false,
      errors: { name: "Organization name must contain a letter or digit." },
    });
  });
});

describe("slugify", () => {
  it("lowercases, joins words with single dashes and trims dashes", () => {
    expect(slugify("  NU -- Volunteer   Club ")).toBe("nu-volunteer-club");
  });

  it("drops accents", () => {
    expect(slugify("Café Crème")).toBe("cafe-creme");
  });

  it("caps the slug at 60 characters without a trailing dash", () => {
    const slug = slugify(`${"a".repeat(59)} b`);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("parseRole", () => {
  it("accepts the three schema roles", () => {
    expect(parseRole("ORG_ADMIN")).toBe("ORG_ADMIN");
    expect(parseRole("ORGANIZER")).toBe("ORGANIZER");
    expect(parseRole("VOLUNTEER")).toBe("VOLUNTEER");
  });

  it("returns null for anything else", () => {
    expect(parseRole("organizer")).toBeNull();
    expect(parseRole(undefined)).toBeNull();
    expect(parseRole(["ORGANIZER"])).toBeNull();
  });
});

describe("inviteExpiry", () => {
  it("is seven days after now, in UTC ISO format", () => {
    expect(INVITE_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(inviteExpiry(now)).toBe("2026-12-21T12:00:00.000Z");
  });
});

describe("checkInvite", () => {
  it("accepts an unused, unexpired invite for the org in the link", () => {
    expect(checkInvite(invite(), { orgId: "org-a", now, memberOrgIds: [] })).toBe("ok");
  });

  it("rejects a missing invite", () => {
    expect(checkInvite(null, { orgId: "org-a", now, memberOrgIds: [] })).toBe("not-found");
  });

  it("rejects an invite for a different org than the link names", () => {
    expect(checkInvite(invite(), { orgId: "org-b", now, memberOrgIds: [] })).toBe("wrong-org");
  });

  it("rejects an invite that was already used", () => {
    const used = invite({ usedAt: "2026-12-14T11:00:00.000Z" });
    expect(checkInvite(used, { orgId: "org-a", now, memberOrgIds: [] })).toBe("used");
  });

  it("rejects an invite at the exact moment it expires, and after", () => {
    const expiresNow = invite({ expiresAt: now.toISOString() });
    expect(checkInvite(expiresNow, { orgId: "org-a", now, memberOrgIds: [] })).toBe("expired");
    const expired = invite({ expiresAt: "2026-12-01T00:00:00.000Z" });
    expect(checkInvite(expired, { orgId: "org-a", now, memberOrgIds: [] })).toBe("expired");
  });

  it("accepts an invite one millisecond before it expires", () => {
    const almost = invite({ expiresAt: new Date(now.getTime() + 1).toISOString() });
    expect(checkInvite(almost, { orgId: "org-a", now, memberOrgIds: [] })).toBe("ok");
  });

  it("rejects an invite for an org the user already belongs to", () => {
    expect(checkInvite(invite(), { orgId: "org-a", now, memberOrgIds: ["org-a"] })).toBe(
      "already-member",
    );
  });

  it("reports a wrong org before an expired or used invite, so the link leaks nothing about it", () => {
    const usedAndExpired = invite({ usedAt: now.toISOString(), expiresAt: "2026-01-01T00:00:00Z" });
    expect(checkInvite(usedAndExpired, { orgId: "org-b", now, memberOrgIds: [] })).toBe(
      "wrong-org",
    );
  });
});

describe("checkMemberChange", () => {
  const members = [admin, organizer, volunteer];

  it("allows promoting a volunteer to organizer", () => {
    expect(checkMemberChange(members, "u-vol", "ORGANIZER")).toBe("ok");
  });

  it("allows demoting an organizer to volunteer", () => {
    expect(checkMemberChange(members, "u-org", "VOLUNTEER")).toBe("ok");
  });

  it("allows removing a member who is not the last admin", () => {
    expect(checkMemberChange(members, "u-org", null)).toBe("ok");
  });

  it("reports a user who is not a member", () => {
    expect(checkMemberChange(members, "u-nobody", "ORGANIZER")).toBe("not-member");
    expect(checkMemberChange(members, "u-nobody", null)).toBe("not-member");
  });

  it("blocks demoting the last org admin", () => {
    expect(checkMemberChange(members, "u-admin", "ORGANIZER")).toBe("last-admin");
  });

  it("blocks removing the last org admin", () => {
    expect(checkMemberChange(members, "u-admin", null)).toBe("last-admin");
  });

  it("lets an admin step down or be removed when another admin remains", () => {
    const twoAdmins = [...members, { userId: "u-admin2", name: "Bo", role: "ORG_ADMIN" as const }];
    expect(checkMemberChange(twoAdmins, "u-admin", "VOLUNTEER")).toBe("ok");
    expect(checkMemberChange(twoAdmins, "u-admin", null)).toBe("ok");
  });

  it("allows keeping the last admin as admin (a no-op change)", () => {
    expect(checkMemberChange(members, "u-admin", "ORG_ADMIN")).toBe("ok");
  });
});

describe("isOrgAdmin", () => {
  const user = {
    id: "u-1",
    name: "U",
    memberships: [
      { orgId: "org-a", role: "ORG_ADMIN" as const },
      { orgId: "org-b", role: "ORGANIZER" as const },
    ],
    orgId: "org-a",
    role: "ORG_ADMIN" as const,
  };

  it("is true only for an org the user administers", () => {
    expect(isOrgAdmin(user, "org-a")).toBe(true);
    expect(isOrgAdmin(user, "org-b")).toBe(false);
    expect(isOrgAdmin(user, "org-c")).toBe(false);
  });

  it("is false for a signed-out visitor", () => {
    expect(isOrgAdmin(null, "org-a")).toBe(false);
  });
});

describe("summarizeOrgEvents", () => {
  const now = new Date("2026-12-14T12:00:00.000Z");
  const shift = (eventId: string, start: string, end: string, cancelled = false) => ({
    eventId,
    start,
    end,
    cancelled,
  });

  it("orders events by their next shift, soonest first, with no-upcoming events last by name", () => {
    const events = [
      { id: "b", name: "Bake Sale" },
      { id: "z", name: "Zoo Day" },
      { id: "a", name: "Art Walk" },
      { id: "c", name: "Cleanup" },
    ];
    const shifts = [
      shift("z", "2026-12-15T09:00:00.000Z", "2026-12-15T10:00:00.000Z"),
      shift("c", "2026-12-20T09:00:00.000Z", "2026-12-20T10:00:00.000Z"),
      shift("c", "2026-12-16T09:00:00.000Z", "2026-12-16T10:00:00.000Z"),
    ];

    const result = summarizeOrgEvents(events, shifts, now);

    expect(result).toEqual([
      { id: "z", name: "Zoo Day", nextStart: "2026-12-15T09:00:00.000Z", upcomingShiftCount: 1 },
      { id: "c", name: "Cleanup", nextStart: "2026-12-16T09:00:00.000Z", upcomingShiftCount: 2 },
      { id: "a", name: "Art Walk", nextStart: null, upcomingShiftCount: 0 },
      { id: "b", name: "Bake Sale", nextStart: null, upcomingShiftCount: 0 },
    ]);
  });

  it("ignores cancelled shifts and shifts that ended, but counts one still running", () => {
    const shifts = [
      shift("e", "2026-12-14T08:00:00.000Z", "2026-12-14T12:00:00.000Z"),
      shift("e", "2026-12-15T08:00:00.000Z", "2026-12-15T09:00:00.000Z", true),
      shift("e", "2026-12-14T11:00:00.000Z", "2026-12-14T13:00:00.000Z"),
    ];

    expect(summarizeOrgEvents([{ id: "e", name: "E" }], shifts, now)).toEqual([
      { id: "e", name: "E", nextStart: "2026-12-14T11:00:00.000Z", upcomingShiftCount: 1 },
    ]);
  });

  it("breaks a tie on the next start by name", () => {
    const at = "2026-12-15T09:00:00.000Z";
    const shifts = [
      shift("2", at, "2026-12-15T10:00:00.000Z"),
      shift("1", at, "2026-12-15T10:00:00.000Z"),
    ];
    const names = summarizeOrgEvents(
      [
        { id: "2", name: "Beta" },
        { id: "1", name: "Alpha" },
      ],
      shifts,
      now,
    ).map((e) => e.name);
    expect(names).toEqual(["Alpha", "Beta"]);
  });
});
