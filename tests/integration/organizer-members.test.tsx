import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
// The layout's sign-out button imports Auth.js, which can't load under Vitest.
vi.mock("@/lib/auth/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/organizer/members",
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { default: MembersPage } = await import("@/app/organizer/members/page");
const { default: OrganizerLayout } = await import("@/app/organizer/layout");
const { default: OrgAdminPage } = await import("@/app/orgs/[orgId]/page");
const { getOrgRepository } = await import("@/lib/repositories");

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  getSessionUserId.mockResolvedValue("user-admin");
});
afterEach(() => vi.unstubAllEnvs());

const membersPage = (notice?: string) =>
  MembersPage({ searchParams: Promise.resolve(notice ? { notice } : {}) });
const orgAdminPage = (orgId: string, notice?: string) =>
  OrgAdminPage({
    params: Promise.resolve({ orgId }),
    searchParams: Promise.resolve(notice ? { notice } : {}),
  });

describe("members in the organizer console (/organizer/members)", () => {
  it("shows an org admin the members, roles and invite form of the console's org", async () => {
    const html = renderToStaticMarkup(await membersPage());

    expect(html).toContain("Members");
    expect(html).toContain("Avery Admin");
    expect(html).toContain("Olivia Organizer");
    expect(html).toMatch(/<select[^>]*name="role"/);
    expect(html).toContain("Create invite link");
  });

  it("shows the notice from the last member change", async () => {
    const html = renderToStaticMarkup(await membersPage("last-admin"));
    expect(html).toContain("An organization needs at least one org admin");
  });

  it("shows no member data to an organizer", async () => {
    getSessionUserId.mockResolvedValue("user-organizer");
    const html = renderToStaticMarkup(await membersPage());

    expect(html).toContain("Only org admins can manage members");
    expect(html).not.toContain("Avery Admin");
  });
});

describe("organizer console header", () => {
  it("gives an org admin a Members tab and a brand link back home", async () => {
    const html = renderToStaticMarkup(await OrganizerLayout({ children: <p>child</p> }));

    expect(html).toMatch(/<a[^>]*href="\/organizer\/members"[^>]*>Members<\/a>/);
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>[^]*?Event Shift Scheduler/);
  });

  it("shows no Members tab to an organizer", async () => {
    getSessionUserId.mockResolvedValue("user-organizer");
    const html = renderToStaticMarkup(await OrganizerLayout({ children: <p>child</p> }));

    expect(html).not.toContain('href="/organizer/members"');
    expect(html).toMatch(/href="\/organizer\/dashboard"/);
  });
});

describe("/orgs/[orgId] for the console's org", () => {
  it("sends the admin to the Members tab of the organizer console", async () => {
    await expect(orgAdminPage("org-demo")).rejects.toThrow("NEXT_REDIRECT /organizer/members");
  });

  it("carries a known notice along, and drops an unknown one", async () => {
    await expect(orgAdminPage("org-demo", "saved")).rejects.toThrow(
      "NEXT_REDIRECT /organizer/members?notice=saved",
    );
    await expect(orgAdminPage("org-demo", "<b>x</b>")).rejects.toThrow(
      /NEXT_REDIRECT \/organizer\/members$/,
    );
  });

  it("still renders the page for a second org the console doesn't show", async () => {
    const second = await getOrgRepository().createWithAdmin(
      { name: "Second Club", slug: "second-club" },
      "user-admin",
    );

    const html = renderToStaticMarkup(await orgAdminPage(second.id));
    expect(html).toContain("Second Club");
    expect(html).toContain("Create invite link");
  });
});
