import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { organizer, signedOut, volunteer } from "../helpers/users";

// Sign users in by mocking getCurrentUser, so tests don't depend on Auth.js or the user repository.
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

const { getCurrentUser } = await import("@/lib/auth/current-user");
const { default: MyShiftsPage } = await import("@/app/volunteer/my-shifts/page");

// The seed shifts are on Apr 17–18, 2027. vol-ana is on shift-setup (13:00–15:00 UTC) and
// shift-tickets (15:00–18:00 UTC); vol-eli is on shift-sorting and the cancelled shift-delivery.
const BEFORE_ALL = new Date("2026-12-01T00:00:00.000Z");
const MID_FAIR = new Date("2027-04-17T16:00:00.000Z");
const AFTER_FAIR = new Date("2027-04-18T00:00:00.000Z");

async function render(): Promise<string> {
  return renderToStaticMarkup(await MyShiftsPage());
}

function rowHtml(html: string, id: string): string {
  const match = html.match(new RegExp(`<tr[^>]*data-shift-id="${id}"[^>]*>[\\s\\S]*?</tr>`));
  if (!match) throw new Error(`no row for shift ${id}`);
  return match[0];
}

/** The markup of the section with the given heading, up to the next </section>. */
function sectionHtml(html: string, heading: string): string {
  const match = html.match(
    new RegExp(`<section[^>]*>\\s*<h2[^>]*>${heading}</h2>[\\s\\S]*?</section>`),
  );
  if (!match) throw new Error(`no ${heading} section`);
  return match[0];
}

const shiftIds = (html: string) =>
  [...html.matchAll(/data-shift-id="([^"]+)"/g)].map((match) => match[1]);

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(BEFORE_ALL);
  vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-ana"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("My Shifts page", () => {
  it("lists exactly my shifts with event name, time and address", async () => {
    const html = await render();

    expect(shiftIds(html)).toEqual(["shift-setup", "shift-tickets"]);
    const setup = rowHtml(html, "shift-setup");
    expect(setup).toContain("Spring Fair");
    expect(setup).toContain("1:00 PM – 3:00 PM");
    expect(setup).toContain("Centennial Common, 360 Huntington Ave, Boston, MA");
  });

  it("shows the Upcoming section before the Past section", async () => {
    vi.setSystemTime(MID_FAIR);

    const html = await render();

    expect(shiftIds(sectionHtml(html, "Upcoming"))).toEqual(["shift-tickets"]);
    expect(shiftIds(sectionHtml(html, "Past"))).toEqual(["shift-setup"]);
    expect(html.indexOf(">Upcoming</h2>")).toBeLessThan(html.indexOf(">Past</h2>"));
  });

  it("never renders another volunteer's shifts or ids", async () => {
    const html = await render();

    for (const other of ["shift-info-booth", "shift-cleanup", "shift-sorting", "shift-delivery"]) {
      expect(html).not.toContain(other);
    }
    for (const other of ["vol-ben", "vol-cho", "vol-dev", "vol-eli"]) {
      expect(html).not.toContain(other);
    }
  });

  it("shows whether the hours of past shifts are confirmed or pending", async () => {
    vi.setSystemTime(AFTER_FAIR);

    const html = await render();

    expect(rowHtml(html, "shift-setup")).toContain("Confirmed");
    expect(rowHtml(html, "shift-tickets")).toContain("Pending");
    expect(sectionHtml(html, "Upcoming")).toContain("You have no upcoming shifts");
  });

  it("marks a cancelled shift with a Cancelled badge", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-eli"));

    const html = await render();

    expect(rowHtml(html, "shift-delivery")).toContain("Cancelled");
    expect(rowHtml(html, "shift-sorting")).not.toContain("Cancelled");
  });

  it("shows empty states and a link to find shifts for a volunteer with no shifts", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-new"));

    const html = await render();

    expect(shiftIds(html)).toEqual([]);
    expect(html).toContain("You have no upcoming shifts");
    expect(html).toContain("No past shifts yet");
    expect(html).toMatch(/<a[^>]*href="\/volunteer\/shifts"/);
  });

  it("sends a signed-out visitor to sign in, then back here", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(signedOut);

    await expect(render()).rejects.toThrow(
      "NEXT_REDIRECT /signin?callbackUrl=%2Fvolunteer%2Fmy-shifts",
    );
  });

  it("shows an organizer who isn't a volunteer the volunteers-only panel and no shifts", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(organizer());

    const html = await render();

    expect(html).toContain("Only volunteers have shifts");
    expect(shiftIds(html)).toEqual([]);
  });
});
