import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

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

const { default: EventPage } = await import("@/app/organizer/events/[eventId]/page");
const { default: NewEventPage } = await import("@/app/organizer/events/new/page");
const { default: OrganizerLayout } = await import("@/app/organizer/layout");

afterEach(() => vi.unstubAllEnvs());

function renderEventPage(eventId: string, shift?: string) {
  return EventPage({
    params: Promise.resolve({ eventId }),
    searchParams: Promise.resolve(shift ? { shift } : {}),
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

  it("shows the add shift form by default and the edit form for ?shift=<id>", async () => {
    expect(renderToStaticMarkup(await renderEventPage("spring-fair"))).toContain(">Add shift<");
    const editing = renderToStaticMarkup(await renderEventPage("spring-fair", "shift-tickets"));

    expect(editing).toContain(">Edit shift<");
    expect(editing).toMatch(/data-shift-id="shift-tickets"[^>]*aria-current="true"/);
  });

  it("returns not found for an unknown event", async () => {
    await expect(renderEventPage("missing")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows no event data to a volunteer", async () => {
    vi.stubEnv("DEMO_USER_ROLE", "VOLUNTEER");

    const html = renderToStaticMarkup(await renderEventPage("spring-fair"));

    expect(html).toContain("You don&#x27;t have access");
    expect(html).not.toContain("data-shift-id");
  });
});

describe("new event page", () => {
  it("shows an empty event form and asks to save before adding shifts", async () => {
    const html = renderToStaticMarkup(await NewEventPage());

    expect(html).toContain(">Create event<");
    expect(html).toContain("Save the event first, then add its shifts.");
  });
});

describe("organizer layout", () => {
  it("lists the org's events in the sidebar", async () => {
    const html = renderToStaticMarkup(await OrganizerLayout({ children: <p>child</p> }));

    expect(html).toMatch(/href="\/organizer\/events\/spring-fair"/);
    expect(html).toMatch(/href="\/organizer\/events\/food-drive"/);
    expect(html).toContain("New event");
    expect(html).toContain("child");
  });

  it("tells a volunteer they need organizer access instead of rendering the page", async () => {
    vi.stubEnv("DEMO_USER_ROLE", "VOLUNTEER");

    const html = renderToStaticMarkup(await OrganizerLayout({ children: <p>child</p> }));

    expect(html).toContain("You don&#x27;t have access");
    expect(html).not.toContain("child");
    expect(html).not.toContain("/organizer/events/spring-fair");
  });
});
