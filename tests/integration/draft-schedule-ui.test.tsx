import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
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

const { draftScheduleAction } = await import("@/app/organizer/actions");
const { default: EventPage } = await import("@/app/organizer/(console)/events/[eventId]/page");
const { DraftPanel } = await import("@/app/organizer/_components/draft-panel");
const { getDraftRunRepository, getShiftRepository } = await import("@/lib/repositories");

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  revalidatePath.mockClear();
  getSessionUserId.mockResolvedValue("user-organizer");
});
afterEach(() => vi.unstubAllEnvs());

function form(eventId: string): FormData {
  const data = new FormData();
  data.set("eventId", eventId);
  return data;
}

function renderEventPage(eventId: string) {
  return EventPage({ params: Promise.resolve({ eventId }), searchParams: Promise.resolve({}) });
}

describe("draftScheduleAction", () => {
  it("drafts with the rule-based drafter when there is no API key, without signing anyone up", async () => {
    const before = await getShiftRepository().listAll();

    const state = await draftScheduleAction(null, form("spring-fair"));

    expect(state?.ok).toBe(true);
    expect(state?.message).toMatch(/proposed/);
    expect((await getDraftRunRepository().latestForEvent("spring-fair"))?.model).toBe("rule-based");
    expect(await getShiftRepository().listAll()).toEqual(before);
    expect(revalidatePath).toHaveBeenCalledWith("/organizer", "layout");
  });

  it("refuses a volunteer and saves nothing", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");

    const state = await draftScheduleAction(null, form("food-drive"));

    expect(state).toEqual({
      ok: false,
      message: "Only organizers of this event's organization can draft its schedule.",
    });
    expect(await getDraftRunRepository().latestForEvent("food-drive")).toBeNull();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("schedule draft on the event page", () => {
  it("shows the Draft schedule button and the latest run", async () => {
    await draftScheduleAction(null, form("spring-fair"));

    const html = renderToStaticMarkup(await renderEventPage("spring-fair"));

    expect(html).toContain("Schedule draft");
    expect(html).toContain("Draft schedule");
    expect(html).toContain("Latest run by the rule-based drafter");
    expect(html).toContain("Volunteers see nothing until you publish; then each");
  });
});

describe("DraftPanel", () => {
  const shifts = [
    {
      id: "s1",
      eventId: "e1",
      start: "2027-04-17T13:00:00.000Z",
      end: "2027-04-17T15:00:00.000Z",
      minStaff: 1,
      maxStaff: 2,
      cancelled: false,
      assignedVolunteerIds: [],
    },
  ];
  const names = new Map([
    ["vol-ana", "Ana"],
    ["vol-ben", "Ben"],
  ]);

  it("lists proposals with names, times and reasons, and rejections with the failed check", () => {
    const html = renderToStaticMarkup(
      <DraftPanel
        eventId="e1"
        shifts={shifts}
        names={names}
        run={{
          id: "run-1",
          eventId: "e1",
          createdById: "user-organizer",
          model: "claude-opus-5-5",
          inputTokens: 1234,
          outputTokens: 56,
          accepted: [{ shiftId: "s1", volunteerId: "vol-ana", reason: "Free all afternoon" }],
          rejected: [
            {
              shiftId: "s1",
              volunteerId: "vol-ben",
              reason: "Likes setup",
              rejection: "not-available",
            },
          ],
          createdAt: "2026-12-14T10:00:00.000Z",
        }}
      />,
    );

    expect(html).toContain("Latest run by claude-opus-5-5 · 1,234 input / 56 output tokens");
    expect(html).toContain("Proposed (1)");
    expect(html).toContain("Ana");
    expect(html).toContain("Free all afternoon");
    expect(html).toContain("1:00 PM");
    expect(html).toContain("Rejected by the checks (1)");
    expect(html).toContain("Not available for the whole shift");
  });

  it("shows only the button before the first run", () => {
    const html = renderToStaticMarkup(
      <DraftPanel eventId="e1" shifts={shifts} names={names} run={null} />,
    );

    expect(html).toContain("Draft schedule");
    expect(html).not.toContain("Proposed (");
  });
});
