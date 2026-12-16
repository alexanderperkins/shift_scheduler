import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
// The layout's sign-out button imports Auth.js, which can't load under Vitest.
vi.mock("@/lib/auth/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => "/organizer/events/spring-fair",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

const { default: EventPage } = await import("@/app/organizer/(console)/events/[eventId]/page");
const { default: NewEventPage } = await import("@/app/organizer/(console)/events/new/page");
const { default: OrganizerLayout } = await import("@/app/organizer/(console)/layout");

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  getSessionUserId.mockResolvedValue("user-organizer");
});
afterEach(() => vi.unstubAllEnvs());

function renderEventPage(eventId: string, shift?: string, add?: string) {
  return EventPage({
    params: Promise.resolve({ eventId }),
    searchParams: Promise.resolve({ ...(shift ? { shift } : {}), ...(add ? { add } : {}) }),
  });
}

describe("organizer event page", () => {
  it("shows the event, its stats and every one of its shifts", async () => {
    const html = renderToStaticMarkup(await renderEventPage("spring-fair"));

    expect(html).toContain("Spring Fair");
    expect(html).toContain('data-stat="understaffed"');
    for (const id of ["shift-setup", "shift-tickets", "shift-info-booth", "shift-cleanup"]) {
      expect(html).toContain(`data-shift-id="${id}"`);
    }
    expect(html).not.toContain('data-shift-id="shift-sorting"');
  });

  it("lists the event's attendance, with Confirm hours only on checked-out, unconfirmed records", async () => {
    const html = renderToStaticMarkup(await renderEventPage("spring-fair"));
    const section =
      html.match(/<section[^>]*data-section="attendance"[\s\S]*?<\/section>/)?.[0] ?? "";
    const item = (id: string) =>
      section.match(new RegExp(`<li[^>]*data-attendance-id="${id}"[\\s\\S]*?</li>`))?.[0] ?? "";

    // Seed: vol-ana confirmed on shift-setup, pending on shift-tickets; vol-ben confirmed on shift-tickets.
    expect(item("att-ana-setup")).toContain("Confirmed");
    expect(item("att-ana-setup")).not.toContain("Confirm hours");
    expect(item("att-ana-tickets")).toContain("Checked out");
    expect(item("att-ana-tickets")).toMatch(/<button[^>]*>Confirm hours<\/button>/);
    expect(item("att-ana-tickets")).toMatch(
      /<input[^>]*type="hidden"[^>]*name="recordId"[^>]*value="att-ana-tickets"/,
    );
  });

  it("hides the shift form by default and offers an Add shift link instead", async () => {
    const html = renderToStaticMarkup(await renderEventPage("spring-fair"));

    expect(html).not.toContain('aria-labelledby="h-shift"');
    expect(html).toMatch(
      /<a[^>]*href="\/organizer\/events\/spring-fair\?add=1"[^>]*>\+ Add shift<\/a>/,
    );
  });

  it("opens the add shift form for ?add=1 and drops the Add shift link", async () => {
    const html = renderToStaticMarkup(await renderEventPage("spring-fair", undefined, "1"));

    // The form's fields render in the browser only; the server renders its card and title.
    expect(html).toContain('aria-labelledby="h-shift"');
    expect(html).toContain(">Add shift<");
    expect(html).not.toContain("Validation rules");
    expect(html).not.toMatch(/href="[^"]*\?add=1"/);
  });

  it("puts the add and edit shift forms below the shifts table", async () => {
    const adding = renderToStaticMarkup(await renderEventPage("spring-fair", undefined, "1"));
    const editing = renderToStaticMarkup(await renderEventPage("spring-fair", "shift-tickets"));

    for (const html of [adding, editing]) {
      const table = html.indexOf('aria-labelledby="h-shifts"');
      const form = html.indexOf('aria-labelledby="h-shift"');
      expect(table).toBeGreaterThan(-1);
      expect(form).toBeGreaterThan(table);
    }
  });

  it("opens the edit form for ?shift=<id> and marks that row", async () => {
    const editing = renderToStaticMarkup(await renderEventPage("spring-fair", "shift-tickets"));

    expect(editing).toContain('aria-labelledby="h-shift"');
    expect(editing).toContain(">Edit shift<");
    expect(editing).toMatch(/data-shift-id="shift-tickets"[^>]*aria-current="true"/);
  });

  it("hides the event details form behind an Edit details button next to the event name", async () => {
    const html = renderToStaticMarkup(await renderEventPage("spring-fair"));

    expect(html).toMatch(
      /<h1[^>]*>Spring Fair<\/h1>[\s\S]*?<button[^>]*aria-expanded="false"[^>]*>Edit details<\/button>/,
    );
    expect(html).not.toContain('id="ev-name"');
    expect(html).not.toContain(">Event details<");
  });

  it("shows the event's description and link under its name", async () => {
    const html = renderToStaticMarkup(await renderEventPage("food-drive"));

    expect(html).toContain("Sort and pack donated food");
    expect(html).toMatch(
      /<a[^>]*href="https:\/\/example.org\/food-drive"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/,
    );
  });

  it("returns not found for an unknown event", async () => {
    await expect(renderEventPage("missing")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows no event data to a volunteer", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");

    const html = renderToStaticMarkup(await renderEventPage("spring-fair"));

    expect(html).toContain("You don&#x27;t have access");
    expect(html).not.toContain("data-shift-id");
  });
});

describe("new event page", () => {
  it("shows an empty event form and asks to save before adding shifts", async () => {
    const html = renderToStaticMarkup(await NewEventPage({ searchParams: Promise.resolve({}) }));

    expect(html).toContain(">Create event<");
    expect(html).toContain("Save the event first, then add its shifts.");
    expect(html).not.toContain("Validation rules");
  });
});

describe("organizer layout", () => {
  it("lists the event's org's events in the sidebar", async () => {
    const html = renderToStaticMarkup(await renderEventPage("spring-fair"));

    expect(html).toMatch(/href="\/organizer\/events\/spring-fair"/);
    expect(html).toMatch(/href="\/organizer\/events\/food-drive"/);
    expect(html).toContain("New event");
  });

  it("tells a volunteer they need organizer access instead of rendering the page", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");

    const html = renderToStaticMarkup(await renderEventPage("spring-fair"));

    expect(html).toContain("You don&#x27;t have access");
    expect(html).not.toContain("/organizer/events/spring-fair");
    expect(html).not.toContain("/organizer/events/food-drive");
  });

  it("shows who is signed in, with a sign-out button", async () => {
    const html = renderToStaticMarkup(await OrganizerLayout({ children: <p>child</p> }));

    expect(html).toContain("Olivia Organizer");
    expect(html).toContain(">Sign out<");
  });

  it("marks the open event in the events list", async () => {
    const html = renderToStaticMarkup(await renderEventPage("spring-fair"));

    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/organizer\/events\/spring-fair"/);
  });

  it("shows no data and no sign-out button to a signed-out visitor", async () => {
    getSessionUserId.mockResolvedValue(null);

    const layout = renderToStaticMarkup(await OrganizerLayout({ children: <p>child</p> }));
    const page = renderToStaticMarkup(await renderEventPage("spring-fair"));

    expect(layout).not.toContain(">Sign out<");
    expect(page).toContain("You don&#x27;t have access");
    expect(page).not.toContain("/organizer/events/food-drive");
  });
});
