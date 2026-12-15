import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeView } from "@/app/_components/home-view";
import { SiteNav } from "@/app/_components/site-nav";
import type { HomeSummary } from "@/lib/domain/home-summary";
import { AVAILABILITY_PATH, CREATE_ORG_PATH, VOLUNTEER_SHIFTS_PATH } from "@/lib/routes";

const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
// The nav's sign-out button imports Auth.js, which can't load under Vitest.
vi.mock("@/lib/auth/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

const { default: Home } = await import("@/app/page");

const UTC = { timeZone: "UTC", locale: "en-US" };

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  // Before the seeded shifts (Apr 17 and 18, 2027), so they are all upcoming.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T12:00:00.000Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const EMPTY: HomeSummary = {
  orgs: [],
  managedOrgs: null,
  upcomingShifts: null,
  showAvailabilityPrompt: false,
  managesAnyOrg: false,
  isEmpty: true,
};

const linkTo = (href: string) => new RegExp(`<a[^>]*href="${href.replace(/[?]/g, "\\$&")}"`);

describe("home page (/)", () => {
  it("sends a signed-out visitor to sign-in", async () => {
    getSessionUserId.mockResolvedValue(null);

    await expect(Home()).rejects.toThrow("NEXT_REDIRECT /signin?callbackUrl=%2F");
  });

  it("shows an organizer the events they manage, and no volunteer section", async () => {
    getSessionUserId.mockResolvedValue("user-organizer");

    const html = renderToStaticMarkup(await Home());

    expect(html).toContain("Welcome back, Olivia Organizer");
    expect(html).toContain("My organizations");
    expect(html).toContain("Northeastern Volunteer Club");
    expect(html).toMatch(linkTo("/orgs/org-demo"));
    expect(html).toContain("Spring Fair");
    expect(html).toContain("Food Drive");
    expect(html).not.toMatch(linkTo("/organizer/dashboard"));
    expect(html).not.toContain("My upcoming shifts");
  });

  it("shows a volunteer their own upcoming shifts, and no organizer section", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");

    const html = renderToStaticMarkup(await Home());

    expect(html).toContain("My upcoming shifts");
    expect(html).toContain("Spring Fair");
    expect(html).toMatch(linkTo(VOLUNTEER_SHIFTS_PATH));
    // A volunteer sees the org they joined, and no staffing details.
    expect(html).toContain("My organizations");
    expect(html).toMatch(linkTo("/orgs/org-demo"));
    expect(html).not.toContain("below minimum staffing");
    expect(html).not.toMatch(linkTo("/organizer/dashboard"));
  });

  it("asks a volunteer with no upcoming availability to add some", async () => {
    getSessionUserId.mockResolvedValue("vol-cho");

    const html = renderToStaticMarkup(await Home());

    expect(html).toContain("Add your availability");
    expect(html).toMatch(linkTo(AVAILABILITY_PATH));
  });

  it("does not ask a volunteer who has upcoming availability", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");

    const html = renderToStaticMarkup(await Home());

    expect(html).not.toContain("Add your availability");
  });

  it("asks again once all of the volunteer's windows have ended", async () => {
    vi.setSystemTime(new Date("2027-05-01T00:00:00.000Z"));
    getSessionUserId.mockResolvedValue("vol-ana");

    const html = renderToStaticMarkup(await Home());

    expect(html).toContain("Add your availability");
  });
});

describe("HomeView", () => {
  it("shows an empty state with a Create organization button when the user belongs to no org", () => {
    const html = renderToStaticMarkup(<HomeView summary={EMPTY} formatOptions={UTC} />);

    expect(html).toMatch(
      new RegExp(`<a[^>]*href="${CREATE_ORG_PATH}"[^>]*>Create organization</a>`),
    );
    expect(html).not.toContain("My organizations");
    expect(html).not.toContain("My upcoming shifts");
  });

  it("shows per-org counts of understaffed shifts and double-bookings", () => {
    const summary: HomeSummary = {
      ...EMPTY,
      isEmpty: false,
      managesAnyOrg: true,
      orgs: [{ orgId: "org-a", name: "Harbor Club", role: "ORG_ADMIN" }],
      managedOrgs: [
        {
          orgId: "org-a",
          role: "ORG_ADMIN",
          understaffedCount: 3,
          conflictCount: 1,
          events: [
            {
              id: "fair",
              name: "Winter Fair",
              nextStart: "2026-12-20T14:00:00.000Z",
              understaffedCount: 3,
              conflictCount: 1,
            },
          ],
        },
      ],
    };

    const html = renderToStaticMarkup(<HomeView summary={summary} formatOptions={UTC} />);

    expect(html).toContain("Harbor Club");
    expect(html).toMatch(linkTo("/orgs/org-a"));
    expect(html).toContain("Org admin");
    expect(html).toContain("3 shifts below minimum staffing");
    expect(html).toContain("1 double-booking");
    expect(html).toContain("Sun, Dec 20");
    expect(html).toMatch(linkTo("/organizer/events/fair"));
  });

  it("says when a managed org has no upcoming events", () => {
    const summary: HomeSummary = {
      ...EMPTY,
      isEmpty: false,
      managesAnyOrg: true,
      orgs: [{ orgId: "org-a", name: "Harbor Club", role: "ORGANIZER" }],
      managedOrgs: [
        { orgId: "org-a", role: "ORGANIZER", understaffedCount: 0, conflictCount: 0, events: [] },
      ],
    };

    const html = renderToStaticMarkup(<HomeView summary={summary} formatOptions={UTC} />);

    expect(html).toContain("No upcoming events");
  });

  it("lists upcoming shifts with event, time and address, and prompts for missing availability", () => {
    const summary: HomeSummary = {
      ...EMPTY,
      isEmpty: false,
      showAvailabilityPrompt: true,
      upcomingShifts: [
        {
          shiftId: "s1",
          eventId: "fair",
          eventName: "Winter Fair",
          start: "2026-12-20T14:00:00.000Z",
          end: "2026-12-20T17:00:00.000Z",
          address: "1 Main St",
        },
      ],
    };

    const html = renderToStaticMarkup(<HomeView summary={summary} formatOptions={UTC} />);

    expect(html).toContain("Winter Fair");
    expect(html).toContain("2:00 PM – 5:00 PM");
    expect(html).toContain("1 Main St");
    expect(html).toMatch(linkTo(AVAILABILITY_PATH));
  });

  it("says when a volunteer has no upcoming shifts, and skips the prompt when availability is saved", () => {
    const summary: HomeSummary = { ...EMPTY, isEmpty: false, upcomingShifts: [] };

    const html = renderToStaticMarkup(<HomeView summary={summary} formatOptions={UTC} />);

    expect(html).toContain("No upcoming shifts");
    expect(html).not.toMatch(linkTo(AVAILABILITY_PATH));
  });
});

describe("SiteNav", () => {
  it("has no Organizer menu: orgs are reached from the home page", () => {
    const html = renderToStaticMarkup(<SiteNav userName="Olivia" />);

    expect(html).not.toMatch(linkTo("/organizer/dashboard"));
    expect(html).toMatch(linkTo(VOLUNTEER_SHIFTS_PATH));
    expect(html).toContain("Sign out");
  });

  it("links every signed-in user to their availability", () => {
    expect(renderToStaticMarkup(<SiteNav userName="New" />)).toMatch(linkTo(AVAILABILITY_PATH));
  });

  it("links to Browse events (#21)", () => {
    expect(renderToStaticMarkup(<SiteNav userName="Ana" />)).toMatch(
      /<a[^>]*href="\/events"[^>]*>Browse events<\/a>/,
    );
  });
});

describe("home page volunteer link", () => {
  it("links volunteers to the shifts they can sign up for", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");

    const html = renderToStaticMarkup(await Home());

    expect(html).toMatch(/<a[^>]*href="\/volunteer\/shifts"[^>]*>Volunteer shifts<\/a>/);
  });
});
