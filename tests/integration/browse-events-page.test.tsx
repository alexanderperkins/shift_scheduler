import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "@/lib/domain/permissions";
import { organizer, signedOut } from "../helpers/users";

// Fixed data instead of the demo seed, so these tests don't change when the seed does.
// Now is 2026-12-01T00:00Z.
const fixtures = vi.hoisted(() => {
  const at = (day: string, hhmm: string) => `2026-12-${day}T${hhmm}:00.000Z`;
  const event = (
    id: string,
    orgId: string,
    name: string,
    category: string,
    status: "DRAFT" | "PUBLISHED",
  ) => ({ id, orgId, name, category, address: null, status });
  const shift = (
    id: string,
    eventId: string,
    start: string,
    end: string,
    maxStaff: number,
    assignedVolunteerIds: string[] = [],
    cancelled = false,
  ) => ({ id, eventId, start, end, minStaff: 1, maxStaff, cancelled, assignedVolunteerIds });

  return {
    events: [
      // org-a and org-b: I volunteer. org-c: not a member. org-d: I only organize.
      event("a-fair", "org-a", "Spring Fair", "COMMUNITY", "PUBLISHED"),
      event("a-gala", "org-a", "Winter Gala", "FUNDRAISING", "PUBLISHED"),
      event("a-draft", "org-a", "Secret Planning", "COMMUNITY", "DRAFT"),
      event("b-clean", "org-b", "Park Cleanup", "ENVIRONMENT", "PUBLISHED"),
      event("c-run", "org-c", "Charity Run", "SPORTS", "PUBLISHED"),
      event("d-fest", "org-d", "Food Festival", "HEALTH", "PUBLISHED"),
    ],
    shifts: [
      shift("fair-setup", "a-fair", at("05", "14:00"), at("05", "16:00"), 3, ["vol-me", "vol-x"]),
      shift("fair-tickets", "a-fair", at("05", "16:00"), at("05", "18:00"), 2, ["vol-x", "vol-y"]),
      shift("fair-cancelled", "a-fair", at("06", "14:00"), at("06", "16:00"), 3, [], true),
      // Started an hour ago, ends in two hours: no longer upcoming.
      shift("fair-started", "a-fair", "2026-11-30T23:00:00.000Z", at("01", "02:00"), 3),
      shift("fair-past", "a-fair", "2026-11-20T14:00:00.000Z", "2026-11-20T16:00:00.000Z", 3),
      shift("gala-bar", "a-gala", at("12", "22:00"), at("13", "01:00"), 4),
      shift("clean-north", "b-clean", at("07", "14:00"), at("07", "17:00"), 5, ["vol-x", "vol-y"]),
      shift("draft-shift", "a-draft", at("08", "14:00"), at("08", "16:00"), 2),
      shift("run-shift", "c-run", at("09", "14:00"), at("09", "16:00"), 2),
      shift("fest-shift", "d-fest", at("10", "14:00"), at("10", "16:00"), 2),
    ],
  };
});

vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: vi.fn() }));
// The site nav's sign-out button imports Auth.js, which can't load under Vitest.
vi.mock("@/lib/auth/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
// The nav's notification bell reads the path.
vi.mock("next/navigation", () => ({ usePathname: () => "/events" }));
vi.mock("@/lib/repositories", async () => {
  const { createInMemoryEventRepository } =
    await import("@/lib/repositories/in-memory-event-repository");
  const { createInMemoryShiftRepository } =
    await import("@/lib/repositories/in-memory-shift-repository");
  type Events = Parameters<typeof createInMemoryEventRepository>[0];
  const events = createInMemoryEventRepository(fixtures.events as Events);
  const shifts = createInMemoryShiftRepository(fixtures.shifts);
  return { getEventRepository: () => events, getShiftRepository: () => shifts };
});

const { getCurrentUser } = await import("@/lib/auth/current-user");
const { default: BrowseEventsPage } = await import("@/app/events/page");

const me: CurrentUser = {
  id: "vol-me",
  name: "Me",
  memberships: [
    { orgId: "org-a", role: "VOLUNTEER" },
    { orgId: "org-b", role: "VOLUNTEER" },
    { orgId: "org-d", role: "ORGANIZER" },
  ],
  orgId: "org-d",
  role: "ORGANIZER",
};

type Query = { category?: string | string[]; q?: string | string[] };

async function render(query: Query = {}): Promise<string> {
  return renderToStaticMarkup(await BrowseEventsPage({ searchParams: Promise.resolve(query) }));
}

const shownEvents = (html: string) =>
  [...html.matchAll(/data-event-id="([^"]+)"/g)].map((match) => match[1]);

/** The markup of one shift's element, from its opening tag to the next shift or the end. */
function shiftHtml(html: string, id: string): string {
  const start = html.indexOf(`data-shift-id="${id}"`);
  if (start < 0) throw new Error(`no shift ${id}`);
  const next = html.indexOf("data-shift-id=", start + 1);
  return html.slice(start, next < 0 ? undefined : next);
}

/** The <input> tag of one category checkbox. */
function checkbox(html: string, category: string): string {
  const tag = html.match(
    new RegExp(`<input(?=[^>]*type="checkbox")(?=[^>]*value="${category}")[^>]*>`),
  )?.[0];
  if (!tag) throw new Error(`no checkbox for ${category}`);
  return tag;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T00:00:00.000Z"));
  vi.mocked(getCurrentUser).mockResolvedValue(me);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("browse events page (/events, #21)", () => {
  it("lists only published events of orgs where I volunteer, by name", async () => {
    const html = await render();

    expect(shownEvents(html)).toEqual(["b-clean", "a-fair", "a-gala"]);
    expect(html).not.toContain("Secret Planning");
    expect(html).not.toContain("Charity Run");
    expect(html).not.toContain("Food Festival");
  });

  it("shows each event's upcoming, non-cancelled shifts only", async () => {
    const html = await render();

    for (const id of ["fair-setup", "fair-tickets", "gala-bar", "clean-north"]) {
      expect(html).toContain(`data-shift-id="${id}"`);
    }
    for (const id of ["fair-cancelled", "fair-started", "fair-past", "draft-shift", "run-shift"]) {
      expect(html).not.toContain(`data-shift-id="${id}"`);
    }
  });

  it("shows open spots on each shift", async () => {
    const html = await render();

    expect(shiftHtml(html, "fair-setup")).toContain("1 spot left");
    expect(shiftHtml(html, "clean-north")).toContain("3 spots left");
    expect(shiftHtml(html, "gala-bar")).toContain("4 spots left");
    expect(shiftHtml(html, "fair-tickets")).toContain("Full");
  });

  it("filters by the categories in the URL", async () => {
    const html = await render({ category: ["COMMUNITY", "ENVIRONMENT"] });

    expect(shownEvents(html)).toEqual(["b-clean", "a-fair"]);
  });

  it("filters by the name in the URL, trimmed and ignoring case", async () => {
    const html = await render({ q: "  GALA " });

    expect(shownEvents(html)).toEqual(["a-gala"]);
  });

  it("combines the filters, and says so when nothing matches", async () => {
    expect(shownEvents(await render({ category: "COMMUNITY", q: "fair" }))).toEqual(["a-fair"]);

    const none = await render({ category: "COMMUNITY", q: "park" });
    expect(shownEvents(none)).toEqual([]);
    expect(none).toContain("No events match");
  });

  it("ignores unknown categories in the URL", async () => {
    const html = await render({ category: ["BOGUS", "<script>"] });

    expect(shownEvents(html)).toEqual(["b-clean", "a-fair", "a-gala"]);
    expect(html).not.toContain("BOGUS");
  });

  it("keeps the filters in a GET form to /events, filled in from the URL", async () => {
    const html = await render({ category: ["COMMUNITY", "SPORTS"], q: " fair " });

    const form = html.match(/<form[^>]*action="\/events"[^>]*>/)?.[0] ?? "";
    expect(form).toMatch(/method="get"/i);
    expect(checkbox(html, "COMMUNITY")).toContain('name="category"');
    expect(checkbox(html, "COMMUNITY")).toContain('checked=""');
    expect(checkbox(html, "SPORTS")).toContain('checked=""');
    expect(checkbox(html, "HEALTH")).not.toContain("checked");
    expect(html).toMatch(/<input(?=[^>]*name="q")(?=[^>]*value="fair")[^>]*>/);
  });

  it("is read-only: no sign-up controls, just a link to the volunteer shifts page", async () => {
    const html = await render();

    expect(html).not.toContain("Sign up</button>");
    expect(html).not.toContain('name="shiftId"');
    // A link of its own, not just the site nav's "Volunteer shifts".
    expect(html).toMatch(/<a[^>]*href="\/volunteer\/shifts"[^>]*>[^<]*sign up[^<]*<\/a>/i);
  });

  it("does not show other volunteers' ids", async () => {
    const html = await render();

    expect(html).not.toContain("vol-x");
    expect(html).not.toContain("vol-y");
  });

  it.each([
    ["an organizer", organizer("user-organizer", "org-a")],
    ["a signed-out visitor", signedOut],
  ])("shows %s the volunteers-only notice and no events", async (_label, user) => {
    vi.mocked(getCurrentUser).mockResolvedValue(user);

    const html = await render();

    expect(html).toContain("Only volunteers can browse events");
    expect(html).not.toContain("data-event-id");
    expect(html).not.toMatch(/<form[^>]*action="\/events"/);
  });
});
