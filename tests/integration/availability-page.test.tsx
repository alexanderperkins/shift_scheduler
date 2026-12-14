import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));

const { default: AvailabilityPage } = await import("@/app/availability/page");

beforeEach(() => vi.stubEnv("DATABASE_URL", ""));
afterEach(() => vi.unstubAllEnvs());

async function render(userId: string) {
  getSessionUserId.mockResolvedValue(userId);
  return renderToStaticMarkup(await AvailabilityPage());
}

describe("availability page", () => {
  it("shows only the signed-in volunteer's windows, each with a remove button", async () => {
    const html = await render("vol-ana");

    expect(html).toContain("My availability");
    expect(html).toContain('data-window-id="avail-ana-fair"');
    expect(html).toContain("Apr 17, 2027, 12:00 PM – 6:00 PM");
    expect(html).not.toContain("avail-ben-fair");
    expect(html).toContain('name="id" value="avail-ana-fair"');
    expect(html).toContain(">Remove<");
  });

  it("shows the week calendar and the exact-times form", async () => {
    const html = await render("vol-ana");

    // The calendar depends on the browser's time zone, so the server renders its placeholder.
    expect(html).toContain('aria-labelledby="h-calendar"');
    expect(html).toContain("Loading calendar…");
    expect(html).toContain("Add exact times");
  });

  it("sends a signed-out visitor to sign-in", async () => {
    getSessionUserId.mockResolvedValue(null);

    await expect(AvailabilityPage()).rejects.toThrow(
      "NEXT_REDIRECT /signin?callbackUrl=%2Favailability",
    );
  });

  it("lets an organizer who is not a volunteer set their own availability, without seeing anyone else's", async () => {
    const html = await render("user-organizer");

    expect(html).toContain("Add exact times");
    expect(html).not.toContain("Only volunteers");
    expect(html).not.toContain("avail-ana-fair");
  });
});
