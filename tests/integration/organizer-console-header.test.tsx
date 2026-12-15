import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
// The layout's sign-out button imports Auth.js, which can't load under Vitest.
vi.mock("@/lib/auth/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => "/organizer/dashboard",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

const { default: OrganizerLayout } = await import("@/app/organizer/(console)/layout");
const { default: EventPage } = await import("@/app/organizer/(console)/events/[eventId]/page");

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  getSessionUserId.mockResolvedValue("user-admin");
});
afterEach(() => vi.unstubAllEnvs());

describe("organizer console header", () => {
  it("uses the home page's site nav, with the brand linking back home", async () => {
    const html = renderToStaticMarkup(await OrganizerLayout({ children: <p>child</p> }));

    expect(html).toMatch(/<nav aria-label="Main"/);
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>[^]*?Shift Scheduler/);
    expect(html).not.toContain('href="/organizer/members"');
  });

  it("uses the home page's light theme instead of the dark ops header and sidebar", async () => {
    const html = renderToStaticMarkup(await OrganizerLayout({ children: <p>child</p> }));

    expect(html).toContain("home-theme");
    expect(html).toContain("bg-[#f6f6f3]");
    expect(html).not.toMatch(/\bbg-side\b/);
  });

  it("links back to the open event's org dashboard", async () => {
    const html = renderToStaticMarkup(
      await EventPage({
        params: Promise.resolve({ eventId: "spring-fair" }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(html).toMatch(/<a[^>]*href="\/organizer\/dashboard\?org=org-demo"[^>]*>[^<]*Dashboard/);
  });
});
