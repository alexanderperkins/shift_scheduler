import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const { default: AvailabilityPage } = await import("@/app/availability/page");

beforeEach(() => vi.stubEnv("DATABASE_URL", ""));
afterEach(() => vi.unstubAllEnvs());

async function render(role: string) {
  vi.stubEnv("DEMO_USER_ROLE", role);
  return renderToStaticMarkup(await AvailabilityPage());
}

describe("availability page", () => {
  it("shows only the signed-in volunteer's windows, each with a remove button", async () => {
    const html = await render("VOLUNTEER");

    expect(html).toContain("My availability");
    expect(html).toContain('data-window-id="avail-ana-fair"');
    expect(html).toContain("Dec 5, 2026, 12:00 PM – 6:00 PM");
    expect(html).not.toContain("avail-ben-fair");
    expect(html).toContain('name="id" value="avail-ana-fair"');
    expect(html).toContain(">Remove<");
  });

  it("shows the add form", async () => {
    const html = await render("VOLUNTEER");

    expect(html).toContain("Add availability");
  });

  it.each(["ORGANIZER", "SIGNED_OUT"])("shows no windows and no form to %s", async (role) => {
    const html = await render(role);

    expect(html).toContain("Only volunteers can set availability");
    expect(html).not.toContain("data-window-id");
    expect(html).not.toContain("Add availability");
  });
});
