import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { organizer, signedOut, volunteer } from "../helpers/users";

// Mock getCurrentUser directly, so these tests don't depend on the session or the user repository.
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { getCurrentUser } = await import("@/lib/auth/current-user");
const { default: VolunteerShiftsPage } = await import("@/app/volunteer/shifts/page");

async function render(): Promise<string> {
  return renderToStaticMarkup(await VolunteerShiftsPage());
}

/** The markup of one shift row, from its opening <tr> to the matching </tr>. */
function rowHtml(html: string, id: string): string {
  const match = html.match(new RegExp(`<tr[^>]*data-shift-id="${id}"[^>]*>[\\s\\S]*?</tr>`));
  if (!match) throw new Error(`no row for shift ${id}`);
  return match[0];
}

/** The "My shifts" section's markup. Its rows carry data-my-shift-id, so rowHtml never matches them. */
function myShiftsHtml(html: string): string {
  const match = html.match(/<section[^>]*data-section="my-shifts"[^>]*>[\s\S]*?<\/section>/);
  if (!match) throw new Error("no My shifts section");
  return match[0];
}

/** The shift ids listed in the "My shifts" section, in page order. */
function myShiftIds(html: string): string[] {
  return [...myShiftsHtml(html).matchAll(/data-my-shift-id="([^"]+)"/g)].map((m) => m[1]);
}

/** The markup of one "My shifts" row. */
function myRowHtml(html: string, id: string): string {
  const match = myShiftsHtml(html).match(
    new RegExp(`<tr[^>]*data-my-shift-id="${id}"[^>]*>[\\s\\S]*?</tr>`),
  );
  if (!match) throw new Error(`no My shifts row for ${id}`);
  return match[0];
}

/** The collapsed Ended shifts section, from its <details> tag on. */
function endedHtml(html: string): string {
  const start = html.indexOf("<details");
  if (start === -1) throw new Error("no Ended shifts section");
  return html.slice(start);
}

const SPRING_FAIR_ADDRESS = "Centennial Common, 360 Huntington Ave, Boston, MA";
const FOOD_DRIVE_ADDRESS = "Curry Student Center, 346 Huntington Ave, Boston, MA";
/** After every seed shift has ended (the last ones end at 19:00 UTC on Apr 18, 2027). */
const AFTER_ALL_SEED_SHIFTS = "2027-04-19T00:00:00.000Z";

/** True when the row has a ${label} button, and it has the disabled attribute (not just a disabled: class). */
function isDisabled(row: string, label: string): boolean {
  const tag = row.match(new RegExp(`<button[^>]*>${label}</button>`))?.[0];
  if (!tag) throw new Error(`no ${label} button in row`);
  return /\sdisabled=""/.test(tag);
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T00:00:00.000Z"));
  vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-ana"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("volunteer shifts page", () => {
  it("lists the org's non-cancelled shifts with event names, times and spots left", async () => {
    const html = await render();

    for (const id of [
      "shift-setup",
      "shift-tickets",
      "shift-info-booth",
      "shift-cleanup",
      "shift-sorting",
    ]) {
      expect(html).toContain(`data-shift-id="${id}"`);
    }
    expect(html).not.toContain('data-shift-id="shift-delivery"');
    const infoBooth = rowHtml(html, "shift-info-booth");
    expect(infoBooth).toContain("Spring Fair");
    expect(infoBooth).toContain("4:00 PM – 7:00 PM");
    expect(infoBooth).toMatch(/1 spot left/);
  });

  it("offers Withdraw on my shifts and Sign up on the others, each posting only the shift id", async () => {
    // vol-ben has no attendance record on shift-info-booth (vol-ana's seed records would block Withdraw).
    vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-ben"));
    const html = await render();

    const mine = rowHtml(html, "shift-info-booth");
    expect(isDisabled(mine, "Withdraw")).toBe(false);
    expect(mine).toContain("Signed up");
    expect(mine).toMatch(
      /<input[^>]*type="hidden"[^>]*name="shiftId"[^>]*value="shift-info-booth"/,
    );

    const open = rowHtml(html, "shift-setup");
    expect(isDisabled(open, "Sign up")).toBe(false);
  });

  it("disables Withdraw on a shift I have checked in to", async () => {
    // vol-ana's seed attendance includes a record on shift-setup.
    const html = await render();

    expect(isDisabled(rowHtml(html, "shift-setup"), "Withdraw")).toBe(true);
  });

  it("offers Check in on my shift once the window opens, posting only the shift id", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-ben"));
    // 15:50 UTC on Apr 17, 2027: shift-info-booth (vol-ben's, 16:00–19:00, no record) opens for check-in.
    vi.setSystemTime(new Date("2027-04-17T15:50:00.000Z"));

    const row = myRowHtml(await render(), "shift-info-booth");

    expect(row).toMatch(/<button[^>]*>Check in<\/button>/);
    expect(row).toMatch(/<input[^>]*type="hidden"[^>]*name="shiftId"[^>]*value="shift-info-booth"/);
  });

  it("shows confirmed hours and a CSV download link", async () => {
    vi.setSystemTime(new Date(AFTER_ALL_SEED_SHIFTS));

    const html = await render();

    // vol-ana: shift-setup confirmed, 12:55–15:05 clamped to 13:00–15:00.
    expect(html).toContain("Confirmed service hours: 2 h 0 min");
    expect(html).toMatch(/<a[^>]*href="\/volunteer\/hours.csv"[^>]*>Download CSV<\/a>/);
  });

  it("disables Sign up on a full shift", async () => {
    const html = await render();

    expect(isDisabled(rowHtml(html, "shift-cleanup"), "Sign up")).toBe(true);
  });

  it("disables Withdraw and Sign up once a shift has started", async () => {
    // 16:30 UTC on Apr 17, 2027: shift-tickets (mine) and shift-info-booth (open, not full) have started
    // but not ended.
    vi.setSystemTime(new Date("2027-04-17T16:30:00.000Z"));

    const html = await render();

    expect(isDisabled(rowHtml(html, "shift-info-booth"), "Sign up")).toBe(true);
    expect(isDisabled(rowHtml(html, "shift-tickets"), "Withdraw")).toBe(true);
  });

  it("shows a cancelled shift I'm on as cancelled, with no button", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-eli"));

    const html = await render();

    const row = rowHtml(html, "shift-delivery");
    expect(row).toContain("Cancelled");
    expect(row).not.toContain("<button");
    expect(row).not.toContain("<form");
  });

  it("moves my ended shifts into a collapsed Ended shifts section and hides others' ended shifts", async () => {
    // 20:30 UTC on Apr 17, 2027: every Spring Fair shift has ended; vol-ana was on setup and tickets.
    vi.setSystemTime(new Date("2027-04-17T20:30:00.000Z"));

    const html = await render();

    const [main, ended] = html.split("<details");
    expect(ended).toBeDefined();
    expect(html).not.toMatch(/<details[^>]*\sopen/);
    expect(ended).toContain("Ended shifts (2)");
    for (const id of ["shift-setup", "shift-tickets"]) {
      expect(main).not.toContain(`data-shift-id="${id}"`);
      expect(rowHtml(ended, id)).not.toContain("<button");
    }
    for (const id of ["shift-info-booth", "shift-cleanup"]) {
      expect(html).not.toContain(`data-shift-id="${id}"`);
    }
    expect(main).toContain('data-shift-id="shift-sorting"');
  });

  it("has no Ended shifts section when none of my shifts has ended", async () => {
    const html = await render();

    expect(html).not.toContain("<details");
  });

  it("does not show other volunteers' ids", async () => {
    const html = await render();

    for (const other of ["vol-ben", "vol-cho", "vol-dev", "vol-eli"]) {
      expect(html).not.toContain(other);
    }
  });

  describe("My shifts section", () => {
    it("comes first and lists only my upcoming shifts, soonest first, with event name, time and address", async () => {
      vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-ben"));

      const html = await render();

      expect(html.indexOf('data-section="my-shifts"')).toBeGreaterThan(-1);
      expect(html.indexOf('data-section="my-shifts"')).toBeLessThan(html.indexOf("data-shift-id="));
      expect(myShiftIds(html)).toEqual(["shift-tickets", "shift-info-booth", "shift-sorting"]);

      const tickets = myRowHtml(html, "shift-tickets");
      expect(tickets).toContain("Spring Fair");
      expect(tickets).toContain("3:00 PM – 6:00 PM");
      expect(tickets).toContain(SPRING_FAIR_ADDRESS);

      const sorting = myRowHtml(html, "shift-sorting");
      expect(sorting).toContain("Food Drive");
      expect(sorting).toContain("2:00 PM – 5:00 PM");
      expect(sorting).toContain(FOOD_DRIVE_ADDRESS);
    });

    it("keeps a shift in progress and drops one that has ended", async () => {
      // 16:30 UTC on Apr 17, 2027: vol-ana's setup (13:00–15:00) has ended, tickets (15:00–18:00) has not.
      vi.setSystemTime(new Date("2027-04-17T16:30:00.000Z"));

      const html = await render();

      expect(myShiftIds(html)).toEqual(["shift-tickets"]);
    });

    it("shows a cancelled shift of mine with a Cancelled badge", async () => {
      vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-eli"));

      const html = await render();

      expect(myShiftIds(html)).toEqual(["shift-sorting", "shift-delivery"]);
      expect(myRowHtml(html, "shift-delivery")).toContain("Cancelled");
      expect(myRowHtml(html, "shift-sorting")).not.toContain("Cancelled");
    });

    it("says so when I have no upcoming shifts", async () => {
      vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-nobody"));

      const html = await render();

      expect(myShiftIds(html)).toEqual([]);
      expect(myShiftsHtml(html)).toContain("You have no upcoming shifts");
    });
  });

  describe("Ended shifts", () => {
    beforeEach(() => {
      vi.setSystemTime(new Date(AFTER_ALL_SEED_SHIFTS));
    });

    it("shows each ended shift's address and my hours status from my attendance", async () => {
      const ended = endedHtml(await render());

      const setup = rowHtml(ended, "shift-setup");
      expect(setup).toContain(SPRING_FAIR_ADDRESS);
      expect(setup).toContain("Confirmed");

      const tickets = rowHtml(ended, "shift-tickets");
      expect(tickets).toContain(SPRING_FAIR_ADDRESS);
      expect(tickets).toContain("Pending");
    });

    it("shows Not checked in when I have no attendance record for an ended shift", async () => {
      vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-ben"));

      const ended = endedHtml(await render());

      expect(rowHtml(ended, "shift-tickets")).toContain("Confirmed");
      expect(rowHtml(ended, "shift-info-booth")).toContain("Not checked in");
      const sorting = rowHtml(ended, "shift-sorting");
      expect(sorting).toContain("Not checked in");
      expect(sorting).toContain(FOOD_DRIVE_ADDRESS);
    });
  });

  describe("another volunteer's data", () => {
    // vol-ana is on shift-setup and shift-tickets only.
    const anasShifts = ["shift-setup", "shift-tickets"];

    function expectNoOtherVolunteer(html: string) {
      for (const other of ["vol-ben", "vol-cho", "vol-dev", "vol-eli"]) {
        expect(html).not.toContain(other);
      }
      expect(html).not.toContain("att-");
      expect(html).not.toMatch(/\b(Ben|Cho|Dev|Eli)\b/);
    }

    it("never appears in My shifts: their shifts, ids or names", async () => {
      const html = await render();

      expect(myShiftIds(html)).toEqual(anasShifts);
      expectNoOtherVolunteer(html);
    });

    it("never appears in Ended shifts: their shifts, attendance or names", async () => {
      vi.setSystemTime(new Date(AFTER_ALL_SEED_SHIFTS));

      const html = await render();

      const endedIds = [...endedHtml(html).matchAll(/data-shift-id="([^"]+)"/g)].map((m) => m[1]);
      expect(endedIds).toEqual(anasShifts);
      // vol-ben's confirmed record on shift-tickets must not confirm vol-ana's.
      expect(rowHtml(endedHtml(html), "shift-tickets")).not.toContain("Confirmed");
      expectNoOtherVolunteer(html);
    });
  });

  it.each([
    ["an organizer", organizer()],
    ["a signed-out visitor", signedOut],
  ])("shows %s a volunteers-only notice and no forms", async (_label, user) => {
    vi.mocked(getCurrentUser).mockResolvedValue(user);

    const html = await render();

    expect(html).toContain("Only volunteers can sign up for shifts");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("data-shift-id");
  });
});
