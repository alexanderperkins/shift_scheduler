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
    const html = await render();

    const mine = rowHtml(html, "shift-setup");
    expect(isDisabled(mine, "Withdraw")).toBe(false);
    expect(mine).toContain("Signed up");
    expect(mine).toMatch(/<input[^>]*type="hidden"[^>]*name="shiftId"[^>]*value="shift-setup"/);

    const open = rowHtml(html, "shift-info-booth");
    expect(isDisabled(open, "Sign up")).toBe(false);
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
