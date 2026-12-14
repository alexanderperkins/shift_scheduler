import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardView } from "@/app/organizer/_components/dashboard-view";
import type { OrgEvent } from "@/lib/domain/event";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import { loadDashboard, type DashboardDeps } from "@/lib/organizer/dashboard-service";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";

const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
// The layout's sign-out button imports Auth.js, which can't load under Vitest.
vi.mock("@/lib/auth/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/organizer/dashboard",
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

const { default: DashboardPage } = await import("@/app/organizer/dashboard/page");
const { default: EventPage } = await import("@/app/organizer/(console)/events/[eventId]/page");
const { default: OrganizerPage } = await import("@/app/organizer/(console)/page");

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  getSessionUserId.mockResolvedValue("user-organizer");
});
afterEach(() => vi.unstubAllEnvs());

const ORG = "org-1";
const at = (hhmm: string) => `2026-12-20T${hhmm}:00.000Z`;
const NOW = new Date("2026-12-19T12:00:00.000Z");
const UTC = { timeZone: "UTC", locale: "en-US" };

const organizer: CurrentUser = {
  id: "u-org",
  name: "Olivia",
  memberships: [{ orgId: ORG, role: "ORGANIZER" }],
  orgId: ORG,
  role: "ORGANIZER",
};
const volunteer: CurrentUser = {
  id: "vol-a",
  name: "Ana",
  memberships: [{ orgId: ORG, role: "VOLUNTEER" }],
  orgId: ORG,
  role: "VOLUNTEER",
};

const events: OrgEvent[] = [
  { id: "fair", orgId: ORG, name: "Winter Fair", category: "COMMUNITY", address: null },
  { id: "elsewhere", orgId: "org-2", name: "Other Org Gala", category: "OTHER", address: null },
];

function shift(
  id: string,
  start: string,
  end: string,
  volunteerIds: string[],
  extra: Partial<Shift> = {},
): Shift {
  return {
    id,
    eventId: "fair",
    start: at(start),
    end: at(end),
    minStaff: 2,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: volunteerIds,
    ...extra,
  };
}

/** One shift of each status, one double-booking (vol-ben on tickets and booth), and one cancelled clash. */
const shifts: Shift[] = [
  shift("setup", "08:00", "10:00", ["vol-ana"]),
  shift("tickets", "10:00", "13:00", ["vol-ana", "vol-ben"]),
  shift("booth", "12:00", "14:00", ["vol-ben", "vol-cho", "vol-dev", "vol-eli"]),
  shift("teardown", "12:00", "14:00", ["vol-ana"], { cancelled: true }),
  shift("gala", "08:00", "09:00", ["vol-zed"], { eventId: "elsewhere" }),
];

function deps(user: CurrentUser | null): DashboardDeps {
  return {
    user,
    events: createInMemoryEventRepository(events),
    shifts: createInMemoryShiftRepository(shifts),
    now: () => NOW,
  };
}

async function renderDashboard(user: CurrentUser | null = organizer) {
  const result = await loadDashboard(deps(user));
  if (result.status !== "ok") throw new Error(`expected ok, got ${result.status}`);
  return renderToStaticMarkup(<DashboardView dashboard={result.dashboard} formatOptions={UTC} />);
}

describe("organizer dashboard (repository fakes)", () => {
  it("lists the org's upcoming shifts with their staffing status", async () => {
    const html = await renderDashboard();

    expect(html).toMatch(/data-shift-id="setup"[^>]*data-status="understaffed"/);
    expect(html).toMatch(/data-shift-id="tickets"[^>]*data-status="covered"/);
    expect(html).toMatch(/data-shift-id="booth"[^>]*data-status="overstaffed"/);
    expect(html).toContain("Winter Fair");
  });

  it("leaves out cancelled shifts and other orgs' shifts", async () => {
    const html = await renderDashboard();

    expect(html).not.toContain('data-shift-id="teardown"');
    expect(html).not.toContain('data-shift-id="gala"');
    expect(html).not.toContain("Other Org Gala");
  });

  it("flags the double-booked volunteer on both shifts, naming the conflicting shift", async () => {
    const html = await renderDashboard();

    expect(html).toMatch(
      /data-conflict-shift="tickets"[^>]*data-volunteer="vol-ben"[^>]*data-other-shift="booth"/,
    );
    expect(html).toMatch(
      /data-conflict-shift="booth"[^>]*data-volunteer="vol-ben"[^>]*data-other-shift="tickets"/,
    );
    expect(html).toContain("12:00 PM – 2:00 PM");
    // vol-ana is also on the cancelled teardown shift, which must not count as a clash.
    expect(html).not.toContain('data-volunteer="vol-ana"');
  });

  it("shows the counts in the stats row", async () => {
    const html = await renderDashboard();

    expect(html).toMatch(/data-stat="understaffed"[^]*?>1</);
    expect(html).toMatch(/data-stat="covered"[^]*?>1</);
    expect(html).toMatch(/data-stat="overstaffed"[^]*?>1</);
    expect(html).toMatch(/data-stat="conflicts"[^]*?>1</);
  });

  it("refuses anyone who does not organize an org", async () => {
    await expect(loadDashboard(deps(volunteer))).resolves.toEqual({ status: "forbidden" });
    await expect(loadDashboard(deps(null))).resolves.toEqual({ status: "forbidden" });
  });

  it("shows the org named in the URL to someone who manages several orgs", async () => {
    const twoOrgs: CurrentUser = {
      ...organizer,
      memberships: [
        { orgId: ORG, role: "ORGANIZER" },
        { orgId: "org-2", role: "ORG_ADMIN" },
      ],
    };

    const first = await loadDashboard(deps(twoOrgs));
    const second = await loadDashboard(deps(twoOrgs), { orgId: "org-2" });

    expect(first.status === "ok" && first.orgId).toBe(ORG);
    expect(first.status === "ok" && first.managedOrgIds).toEqual([ORG, "org-2"]);
    expect(second.status === "ok" && second.orgId).toBe("org-2");
    expect(second.status === "ok" && second.dashboard.rows.map((row) => row.eventName)).toEqual([
      "Other Org Gala",
    ]);
  });

  it("refuses an org in the URL that the user doesn't manage", async () => {
    await expect(loadDashboard(deps(organizer), { orgId: "org-2" })).resolves.toEqual({
      status: "forbidden",
    });
  });

  it("says so when there are no upcoming shifts", async () => {
    const result = await loadDashboard({
      ...deps(organizer),
      now: () => new Date("2027-01-01T00:00:00.000Z"),
    });
    if (result.status !== "ok") throw new Error("expected ok");

    const html = renderToStaticMarkup(
      <DashboardView dashboard={result.dashboard} formatOptions={UTC} />,
    );

    expect(html).toContain("No upcoming shifts");
    expect(html).not.toContain("data-shift-id");
  });
});

describe("dashboard page", () => {
  it("shows the demo org's shifts, including past ones with ?show=all", async () => {
    const html = renderToStaticMarkup(
      await DashboardPage({ searchParams: Promise.resolve({ show: "all" }) }),
    );

    expect(html).toContain('data-shift-id="shift-setup"');
    expect(html).toMatch(/data-conflict-shift="shift-tickets"[^>]*data-volunteer="vol-ben"/);
    expect(html).not.toContain('data-shift-id="shift-delivery"');
  });

  it("uses the home page's top bar, not the organizer console's", async () => {
    const html = renderToStaticMarkup(await DashboardPage({ searchParams: Promise.resolve({}) }));

    expect(html).toMatch(/<nav aria-label="Main"/);
    expect(html).toContain("My availability");
    expect(html).not.toContain('aria-label="Sections"');
    expect(html).toMatch(/<h1[^>]*>Dashboard/);
  });

  it("links an organizer to the console to manage events and to each shift", async () => {
    const html = renderToStaticMarkup(await DashboardPage({ searchParams: Promise.resolve({}) }));

    expect(html).toMatch(/<a[^>]*href="\/organizer\/events\?org=org-demo"[^>]*>Manage events/);
    expect(html).toMatch(/href="\/organizer\/events\/spring-fair\?shift=/);
  });

  it("shows no shift data to a volunteer", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");

    const html = renderToStaticMarkup(await DashboardPage({ searchParams: Promise.resolve({}) }));

    expect(html).toContain("You don&#x27;t have access");
    expect(html).not.toContain("data-shift-id");
    expect(html).toMatch(/<nav aria-label="Main"/);
  });

  it("sends a signed-out visitor to sign-in", async () => {
    getSessionUserId.mockResolvedValue(null);
    await expect(DashboardPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      "NEXT_REDIRECT /signin?callbackUrl=%2Forganizer%2Fdashboard",
    );
  });
});

describe("organizer navigation", () => {
  it("links from the events console back to the event's org dashboard", async () => {
    const html = renderToStaticMarkup(
      await EventPage({
        params: Promise.resolve({ eventId: "spring-fair" }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(html).toMatch(/href="\/organizer\/dashboard\?org=org-demo"/);
  });

  it("sends /organizer to the dashboard", () => {
    expect(() => OrganizerPage()).toThrow("NEXT_REDIRECT /organizer/dashboard");
  });
});
