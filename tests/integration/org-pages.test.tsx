import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeView } from "@/app/_components/home-view";
import type { HomeSummary } from "@/lib/domain/home-summary";
import type { Role } from "@/lib/domain/permissions";

const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
// The nav's sign-out button imports Auth.js, which can't load under Vitest.
vi.mock("@/lib/auth/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { default: NewOrgPage } = await import("@/app/orgs/new/page");
const { default: OrgAdminPage } = await import("@/app/orgs/[orgId]/page");
const { default: JoinPage } = await import("@/app/orgs/[orgId]/join/[token]/page");
const { getOrgRepository } = await import("@/lib/repositories");
const { hashInviteToken } = await import("@/lib/orgs/invite-token");

const NOW = new Date("2026-12-14T12:00:00.000Z");

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  getSessionUserId.mockResolvedValue("user-admin");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** Stores an invite for `token` directly, so the test controls its org, role, expiry and use. */
async function storeInvite(
  token: string,
  options: { orgId?: string; role?: Role; expiresAt?: string } = {},
) {
  return getOrgRepository().createInvite({
    orgId: options.orgId ?? "org-demo",
    role: options.role ?? "ORGANIZER",
    tokenHash: hashInviteToken(token),
    expiresAt: options.expiresAt ?? "2026-12-21T12:00:00.000Z",
    createdById: "user-admin",
  });
}

const adminPage = (orgId: string, notice?: string) =>
  OrgAdminPage({
    params: Promise.resolve({ orgId }),
    searchParams: Promise.resolve(notice ? { notice } : {}),
  });
const joinPage = (orgId: string, token: string) =>
  JoinPage({ params: Promise.resolve({ orgId, token }) });

describe("create organization page (/orgs/new)", () => {
  it("sends a signed-out visitor to sign-in and back", async () => {
    getSessionUserId.mockResolvedValue(null);
    await expect(NewOrgPage()).rejects.toThrow("NEXT_REDIRECT /signin?callbackUrl=%2Forgs%2Fnew");
  });

  it("shows the name form to a signed-in user", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");
    const html = renderToStaticMarkup(await NewOrgPage());

    expect(html).toContain("Create an organization");
    expect(html).toMatch(/<input[^>]*name="name"/);
    expect(html).toContain("You&#x27;ll be its org admin");
  });
});

describe("org admin page (/orgs/[orgId]) for an org outside the organizer console", () => {
  /** A second org Avery administers; the console shows her first one (the demo org), so this page renders. */
  async function secondOrg() {
    return getOrgRepository().createWithAdmin(
      { name: "Harbor Cleanup", slug: "harbor" },
      "user-admin",
    );
  }

  it("lists members with their roles, the invite form and open invites", async () => {
    const org = await secondOrg();
    await storeInvite("open-1", { orgId: org.id, role: "VOLUNTEER" });
    const html = renderToStaticMarkup(await adminPage(org.id));

    expect(html).toContain("Harbor Cleanup");
    expect(html).toContain("Avery Admin");
    expect(html).toMatch(/<select[^>]*name="role"/);
    expect(html).toContain("Create invite link");
    expect(html).toContain("Expires Mon, Dec 21");
    expect(html).not.toContain("open-1");
  });

  it("shows a notice from the last member change", async () => {
    const org = await secondOrg();
    const html = renderToStaticMarkup(await adminPage(org.id, "last-admin"));
    expect(html).toContain("An organization needs at least one org admin");
  });

  it("ignores an unknown notice", async () => {
    const org = await secondOrg();
    const html = renderToStaticMarkup(await adminPage(org.id, "<b>hi</b>"));
    expect(html).not.toContain("hi</b>");
  });

  it("shows no member data to an organizer", async () => {
    getSessionUserId.mockResolvedValue("user-organizer");
    const html = renderToStaticMarkup(await adminPage("org-demo"));

    expect(html).toContain("Only org admins can manage members");
    expect(html).not.toContain("Avery Admin");
  });

  it("sends a signed-out visitor to sign-in", async () => {
    getSessionUserId.mockResolvedValue(null);
    await expect(adminPage("org-demo")).rejects.toThrow(
      "NEXT_REDIRECT /signin?callbackUrl=%2Forgs%2Forg-demo",
    );
  });
});

describe("join page (/orgs/[orgId]/join/[token])", () => {
  it("offers to join the org with the invite's role", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");
    const org = await getOrgRepository().createWithAdmin(
      { name: "Park Cleanup", slug: "pc" },
      "user-admin",
    );
    await storeInvite("join-ok", { orgId: org.id, role: "ORGANIZER" });

    const html = renderToStaticMarkup(await joinPage(org.id, "join-ok"));

    expect(html).toContain("Join Park Cleanup");
    expect(html).toContain("as Organizer");
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Join organization/);
  });

  it("explains an expired link", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");
    const org = await getOrgRepository().createWithAdmin(
      { name: "Old", slug: "old" },
      "user-admin",
    );
    await storeInvite("join-expired", { orgId: org.id, expiresAt: "2026-12-01T00:00:00.000Z" });

    const html = renderToStaticMarkup(await joinPage(org.id, "join-expired"));
    expect(html).toContain("This invite link has expired");
    expect(html).not.toContain("Join organization");
  });

  it("explains a used link", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");
    const org = await getOrgRepository().createWithAdmin(
      { name: "Used", slug: "used" },
      "user-admin",
    );
    const invite = await storeInvite("join-used", { orgId: org.id });
    await getOrgRepository().redeemInvite(invite.id, "vol-ben", NOW);

    const html = renderToStaticMarkup(await joinPage(org.id, "join-used"));
    expect(html).toContain("This invite link has already been used");
  });

  it("names no org for a link whose org doesn't match the invite", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");
    await storeInvite("join-wrong", { orgId: "org-demo" });

    const html = renderToStaticMarkup(await joinPage("org-other", "join-wrong"));
    expect(html).toContain("This invite link isn&#x27;t valid");
    expect(html).not.toContain("Northeastern Volunteer Club");
  });

  it("tells a member they are already in the org", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");
    await storeInvite("join-member", { orgId: "org-demo" });

    const html = renderToStaticMarkup(await joinPage("org-demo", "join-member"));
    expect(html).toContain("You&#x27;re already a member of Northeastern Volunteer Club");
  });

  it("sends a signed-out visitor to sign-in and back to the link", async () => {
    getSessionUserId.mockResolvedValue(null);
    await expect(joinPage("org-demo", "abc")).rejects.toThrow(
      "NEXT_REDIRECT /signin?callbackUrl=%2Forgs%2Forg-demo%2Fjoin%2Fabc",
    );
  });
});

describe("home page org cards", () => {
  const summary = (role: "ORG_ADMIN" | "ORGANIZER"): HomeSummary => ({
    managedOrgs: [{ orgId: "org-demo", role, events: [], understaffedCount: 0, conflictCount: 0 }],
    upcomingShifts: null,
    showAvailabilityPrompt: false,
    managesAnyOrg: true,
    isEmpty: false,
  });

  it("links an org admin to the org's member page", () => {
    const html = renderToStaticMarkup(<HomeView summary={summary("ORG_ADMIN")} />);
    expect(html).toMatch(/<a[^>]*href="\/orgs\/org-demo"[^>]*>Manage members/);
  });

  it("shows no member link to an organizer", () => {
    const html = renderToStaticMarkup(<HomeView summary={summary("ORGANIZER")} />);
    expect(html).not.toContain("Manage members");
  });
});

describe("invite link result", () => {
  it("renders on the server, as after a form post without JavaScript, showing the link's path", async () => {
    const { InviteResult } = await import("@/app/orgs/_components/invite-form");
    const html = renderToStaticMarkup(
      <InviteResult
        state={{
          path: "/orgs/org-demo/join/abc",
          role: "ORGANIZER",
          expiresAt: "2026-12-21T12:00:00.000Z",
        }}
      />,
    );

    expect(html).toContain('value="/orgs/org-demo/join/abc"');
    expect(html).toContain("one organizer, valid until Mon, Dec 21");
  });

  it("renders nothing before a link is created", async () => {
    const { InviteResult } = await import("@/app/orgs/_components/invite-form");
    expect(renderToStaticMarkup(<InviteResult state={{}} />)).toBe("");
  });
});

describe("demo newcomer and seeded invite links", () => {
  it("lets the newcomer open the seeded volunteer link and see the demo org", async () => {
    const { DEMO_INVITE_LINKS } = await import("@/lib/repositories/seed-invites");
    getSessionUserId.mockResolvedValue("user-newcomer");

    const html = renderToStaticMarkup(await joinPage("org-demo", DEMO_INVITE_LINKS.volunteer));
    expect(html).toContain("Join Northeastern Volunteer Club");
    expect(html).toContain("Join organization");
  });

  it("shows the seeded expired and used links' messages", async () => {
    const { DEMO_INVITE_LINKS } = await import("@/lib/repositories/seed-invites");
    getSessionUserId.mockResolvedValue("user-newcomer");

    const expired = renderToStaticMarkup(await joinPage("org-demo", DEMO_INVITE_LINKS.expired));
    expect(expired).toContain("This invite link has expired");
    const used = renderToStaticMarkup(await joinPage("org-demo", DEMO_INVITE_LINKS.used));
    expect(used).toContain("This invite link has already been used");
  });
});
