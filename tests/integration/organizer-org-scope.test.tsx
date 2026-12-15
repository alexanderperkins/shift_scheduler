import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
vi.mock("@/lib/auth/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => "/organizer/events",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

const { default: EventPage } = await import("@/app/organizer/(console)/events/[eventId]/page");
const { default: NewEventPage } = await import("@/app/organizer/(console)/events/new/page");
const { default: EventsPage } = await import("@/app/organizer/(console)/events/page");
const { default: DashboardPage } = await import("@/app/organizer/dashboard/page");
const { saveEventAction } = await import("@/app/organizer/actions");
const { getEventRepository, getOrgRepository, getShiftRepository } =
  await import("@/lib/repositories");

/**
 * Olivia organizes the demo org and also runs a second org she created, so the console and the
 * dashboard must follow the org she opened, not her first membership.
 */
let secondOrgId = "";
let secondEventId = "";

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", "");
  const org = await getOrgRepository().createWithAdmin(
    { name: "Second Club", slug: "second-club" },
    "user-organizer",
  );
  secondOrgId = org.id;
  const event = await getEventRepository().create(org.id, {
    name: "Second Club Picnic",
    category: "COMMUNITY",
    address: null,
    description: null,
    link: null,
  });
  secondEventId = event.id;
  await getShiftRepository().create(event.id, {
    start: "2027-05-01T14:00:00.000Z",
    end: "2027-05-01T16:00:00.000Z",
    minStaff: 1,
    maxStaff: 2,
  });
  vi.unstubAllEnvs();
});

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  revalidatePath.mockClear();
  getSessionUserId.mockResolvedValue("user-organizer");
});
afterEach(() => vi.unstubAllEnvs());

const enc = (s: string) => encodeURIComponent(s);

function renderEvent(eventId: string) {
  return EventPage({ params: Promise.resolve({ eventId }), searchParams: Promise.resolve({}) });
}

describe("events console follows the open event's org", () => {
  it("lists only the second org's events beside its event, with links back to that org", async () => {
    const html = renderToStaticMarkup(await renderEvent(secondEventId));

    expect(html).toContain("Second Club Picnic");
    expect(html).not.toContain('href="/organizer/events/spring-fair"');
    expect(html).toContain(`href="/organizer/dashboard?org=${enc(secondOrgId)}"`);
    expect(html).toContain(`href="/organizer/events/new?org=${enc(secondOrgId)}"`);
  });

  it("lists only the demo org's events beside a demo event", async () => {
    const html = renderToStaticMarkup(await renderEvent("spring-fair"));

    expect(html).toContain('href="/organizer/events/food-drive"');
    expect(html).not.toContain(`href="/organizer/events/${secondEventId}"`);
    expect(html).toContain('href="/organizer/dashboard?org=org-demo"');
  });

  it("shows a volunteer no sidebar and no data", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");

    const html = renderToStaticMarkup(await renderEvent("spring-fair"));

    expect(html).toContain("You don&#x27;t have access");
    expect(html).not.toContain('href="/organizer/events/food-drive"');
  });
});

describe("new event page", () => {
  it("opens for the org in the URL, with that org's events beside it", async () => {
    const html = renderToStaticMarkup(
      await NewEventPage({ searchParams: Promise.resolve({ org: secondOrgId }) }),
    );

    expect(html).toContain("New event");
    expect(html).toContain(`href="/organizer/events/${secondEventId}"`);
    expect(html).not.toContain('href="/organizer/events/spring-fair"');
  });

  it("refuses an org the user doesn't manage", async () => {
    const html = renderToStaticMarkup(
      await NewEventPage({ searchParams: Promise.resolve({ org: "org-someone-else" }) }),
    );

    expect(html).toContain("You don&#x27;t have access");
    expect(html).not.toContain("Create event");
  });
});

describe("events index", () => {
  it("opens the first event of the org in the URL", async () => {
    await expect(
      EventsPage({ searchParams: Promise.resolve({ org: secondOrgId }) }),
    ).rejects.toThrow(`NEXT_REDIRECT /organizer/events/${secondEventId}`);
  });

  it("opens the first managed org's first event when the URL names no org", async () => {
    await expect(EventsPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      "NEXT_REDIRECT /organizer/events/food-drive",
    );
  });
});

describe("creating an event", () => {
  const fields = { name: "Bake Sale", category: "FUNDRAISING" };

  it("creates it in the org the form was opened for", async () => {
    const result = await saveEventAction(null, fields, secondOrgId);

    expect(result.status).toBe("saved");
    if (result.status !== "saved") return;
    expect((await getEventRepository().get(result.id))?.orgId).toBe(secondOrgId);
  });

  it("treats an empty org id like a missing one and uses the user's first managed org", async () => {
    const result = await saveEventAction(null, fields, "");

    expect(result.status).toBe("saved");
    if (result.status !== "saved") return;
    expect((await getEventRepository().get(result.id))?.orgId).toBe("org-demo");
  });

  it("refuses an org the user doesn't manage and saves nothing", async () => {
    expect(await saveEventAction(null, fields, "org-someone-else")).toEqual({
      status: "forbidden",
    });
  });
});

describe("dashboard page", () => {
  it("shows the org in the URL and by name, without links to the user's other orgs", async () => {
    const html = renderToStaticMarkup(
      await DashboardPage({ searchParams: Promise.resolve({ org: secondOrgId }) }),
    );

    expect(html).toContain("Second Club");
    expect(html).toContain("Second Club Picnic");
    expect(html).not.toContain("Spring Fair");
    expect(html).toContain(`href="/organizer/events?org=${enc(secondOrgId)}"`);
    expect(html).toContain(`href="/organizer/dashboard?org=${enc(secondOrgId)}&amp;show=all"`);
    expect(html).not.toContain("Switch to");
    expect(html).not.toContain("Northeastern Volunteer Club");
  });

  it("links back to the org's page", async () => {
    const html = renderToStaticMarkup(
      await DashboardPage({ searchParams: Promise.resolve({ org: secondOrgId }) }),
    );

    expect(html).toMatch(
      new RegExp(`<a[^>]*href="/orgs/${enc(secondOrgId)}"[^>]*>← Second Club</a>`),
    );
  });

  it("refuses an org the user doesn't manage instead of showing another one", async () => {
    const html = renderToStaticMarkup(
      await DashboardPage({ searchParams: Promise.resolve({ org: "org-someone-else" }) }),
    );

    expect(html).toContain("You don&#x27;t have access");
    expect(html).not.toContain("Spring Fair");
  });
});
