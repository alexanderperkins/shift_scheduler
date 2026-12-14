import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
// The layout's sign-out button imports Auth.js, which can't load under Vitest.
vi.mock("@/lib/auth/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/organizer/dashboard",
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

const { default: OrganizerLayout } = await import("@/app/organizer/(console)/layout");

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  getSessionUserId.mockResolvedValue("user-admin");
});
afterEach(() => vi.unstubAllEnvs());

describe("organizer console header", () => {
  it("links the brand back home and leaves members to the org page", async () => {
    const html = renderToStaticMarkup(await OrganizerLayout({ children: <p>child</p> }));

    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>[^]*?Event Shift Scheduler/);
    expect(html).toMatch(/href="\/organizer\/dashboard"/);
    expect(html).not.toContain('href="/organizer/members"');
  });
});
