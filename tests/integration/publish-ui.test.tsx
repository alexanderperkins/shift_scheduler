import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
vi.mock("@/lib/auth/auth", () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => "/organizer/events/winter-market",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

const {
  draftScheduleAction,
  editDraftAction,
  inviteVolunteerAction,
  publishDraftAction,
  removeVolunteerAction,
} = await import("@/app/organizer/actions");
const { respondToInvitationAction } = await import("@/app/notifications/actions");
const { default: EventPage } = await import("@/app/organizer/(console)/events/[eventId]/page");
const { default: NotificationsPage } = await import("@/app/notifications/page");
const { GET: countRoute } = await import("@/app/api/notifications/count/route");
const { SiteNav } = await import("@/app/_components/site-nav");
const { getInvitationRepository, getShiftRepository, getEventRepository } =
  await import("@/lib/repositories");

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  revalidatePath.mockClear();
  getSessionUserId.mockResolvedValue("user-organizer");
});
afterEach(() => vi.unstubAllEnvs());

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

async function renderEventPage() {
  return renderToStaticMarkup(
    await EventPage({
      params: Promise.resolve({ eventId: "winter-market" }),
      searchParams: Promise.resolve({}),
    }),
  );
}

// One story, in order, on the shared in-memory demo data: draft → edit → publish → accept.
describe("review, publish and answer (issue #17)", () => {
  it("lets the organizer edit the draft and shows Publish", async () => {
    await draftScheduleAction(null, form({ eventId: "winter-market" }));

    const edited = await editDraftAction(
      null,
      form({ eventId: "winter-market", shiftId: "wm-music", volunteerId: "vol-kim" }),
    );
    expect(edited).toEqual({ ok: true, message: "Draft updated." });

    const html = await renderEventPage();
    expect(html).toContain("Publish");
    expect(html).toMatch(/<select[^>]*name="replaceWith"/);
    expect(html).not.toMatch(/Kim<\/span> → /);
    expect(html).toMatch(/Covered|Understaffed/);
  });

  it("refuses a volunteer trying to publish", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");

    expect(await publishDraftAction(null, form({ eventId: "winter-market" }))).toMatchObject({
      ok: false,
    });
  });

  it("publishes the draft as invitations and assigns nobody", async () => {
    const before = await getShiftRepository().listByEvent("winter-market");

    const state = await publishDraftAction(null, form({ eventId: "winter-market" }));

    expect(state).toEqual({ ok: true, message: "Published. 2 invitations sent." });
    expect(await getShiftRepository().listByEvent("winter-market")).toEqual(before);
    expect((await getEventRepository().get("winter-market"))?.status).toBe("PUBLISHED");
    expect(revalidatePath).toHaveBeenCalled();
    const html = await renderEventPage();
    expect(html).toContain("Published");
    expect(html).toContain("Invited");
  });

  it("shows the volunteer a bell count and the invitations", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");

    const response = await countRoute();
    expect(await response.json()).toEqual({ count: 2 });

    const html = renderToStaticMarkup(await NotificationsPage());
    expect(html).toContain("Winter Market");
    expect(html).toContain("Olivia Organizer");
    expect(html).toContain("Accept");
    expect(html).toContain("Decline");
  });

  it("accepting puts the volunteer on the shift; someone else can't answer", async () => {
    const [invitation] = await getInvitationRepository().listForVolunteer("vol-ana");

    getSessionUserId.mockResolvedValue("vol-kim");
    expect(
      await respondToInvitationAction(null, form({ id: invitation.id, answer: "accept" })),
    ).toMatchObject({ ok: false });

    getSessionUserId.mockResolvedValue("vol-ana");
    expect(
      await respondToInvitationAction(null, form({ id: invitation.id, answer: "accept" })),
    ).toEqual({ ok: true, message: "You're on the shift." });
    expect((await getShiftRepository().get(invitation.shiftId))?.assignedVolunteerIds).toContain(
      "vol-ana",
    );
  });

  it("lets the organizer invite by hand and remove someone, who then sees a notice", async () => {
    expect(
      await inviteVolunteerAction(null, form({ shiftId: "wm-music", volunteerId: "vol-kim" })),
    ).toEqual({ ok: true, message: "Invitation sent." });

    const [accepted] = (await getInvitationRepository().listForVolunteer("vol-ana")).filter(
      (i) => i.status === "accepted",
    );
    expect(
      await removeVolunteerAction(
        null,
        form({ shiftId: accepted.shiftId, volunteerId: "vol-ana" }),
      ),
    ).toEqual({ ok: true, message: "Removed. They have been notified." });

    getSessionUserId.mockResolvedValue("vol-ana");
    const html = renderToStaticMarkup(await NotificationsPage());
    expect(html).toContain("You were removed from");
    // Opening the page marks the notice read, so only the one open invitation is left.
    expect(await (await countRoute()).json()).toEqual({ count: 1 });
  });

  it("counts nothing for a signed-out visitor", async () => {
    getSessionUserId.mockResolvedValue(null);

    expect(await (await countRoute()).json()).toEqual({ count: 0 });
    await expect(NotificationsPage()).rejects.toThrow("NEXT_REDIRECT /signin");
  });
});

describe("SiteNav bell", () => {
  it("links to the notifications page", () => {
    const html = renderToStaticMarkup(<SiteNav userName="Ana" />);

    const bell = /<a [^>]*aria-label="Notifications"[^>]*>/.exec(html)?.[0];
    expect(bell).toContain('href="/notifications"');
  });
});
