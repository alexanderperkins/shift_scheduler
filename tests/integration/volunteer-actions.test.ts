import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { organizer, volunteer } from "../helpers/users";

// Mock getCurrentUser directly, so these tests don't depend on the session or the user repository.
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: vi.fn() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));

const { getCurrentUser } = await import("@/lib/auth/current-user");
const { signUpAction, withdrawAction } = await import("@/app/volunteer/actions");
const { getShiftRepository } = await import("@/lib/repositories");

function form(shiftId?: string): FormData {
  const data = new FormData();
  if (shiftId !== undefined) data.set("shiftId", shiftId);
  return data;
}

const assigned = async (id: string) => (await getShiftRepository().get(id))?.assignedVolunteerIds;

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  // The seed shifts are on 2027-04-17/18; pin the clock before them.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T00:00:00.000Z"));
  vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-eli"));
  revalidatePath.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("volunteer Server Actions", () => {
  it("signs the current volunteer up from a form post, withdraws them again, and refreshes the pages", async () => {
    expect(await signUpAction(null, form("shift-info-booth"))).toEqual({
      status: "signed-up",
      shiftId: "shift-info-booth",
    });
    expect(await assigned("shift-info-booth")).toEqual(["vol-ben", "vol-eli"]);
    expect(revalidatePath).toHaveBeenCalledWith("/volunteer", "layout");
    expect(revalidatePath).toHaveBeenCalledWith("/organizer", "layout");
    expect(revalidatePath).toHaveBeenCalledWith("/availability");

    expect(await withdrawAction(null, form("shift-info-booth"))).toEqual({
      status: "withdrawn",
      shiftId: "shift-info-booth",
    });
    expect(await assigned("shift-info-booth")).toEqual(["vol-ben"]);
  });

  it("returns the block reason and refreshes nothing when the shift is full", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-ana"));

    expect(await signUpAction(null, form("shift-cleanup"))).toEqual({
      status: "blocked",
      reason: "shift-full",
    });
    expect(await assigned("shift-cleanup")).toEqual(["vol-cho", "vol-dev"]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("forbids an organizer on the server and changes nothing", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(organizer());

    expect(await signUpAction(null, form("shift-info-booth"))).toEqual({ status: "forbidden" });
    expect(await withdrawAction(null, form("shift-tickets"))).toEqual({ status: "forbidden" });
    expect(await assigned("shift-info-booth")).toEqual(["vol-ben"]);
    expect(await assigned("shift-tickets")).toEqual(["vol-ana", "vol-ben"]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("forbids a signed-out visitor", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);

    expect(await signUpAction(null, form("shift-info-booth"))).toEqual({ status: "forbidden" });
  });

  it("reports not-found when the form has no shift id", async () => {
    expect(await signUpAction(null, form())).toEqual({ status: "not-found" });
    expect(await withdrawAction(null, form())).toEqual({ status: "not-found" });
  });
});

describe("volunteer attendance Server Actions (#18)", () => {
  it("checks the current volunteer in and out from form posts and refreshes the pages", async () => {
    const { checkInAction, checkOutAction } = await import("@/app/volunteer/actions");
    // vol-ben is on shift-info-booth (16:00–19:00 UTC on Apr 17, 2027) with no attendance record.
    vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-ben"));
    vi.setSystemTime(new Date("2027-04-17T15:50:00.000Z"));

    expect(await checkInAction(null, form("shift-info-booth"))).toEqual({
      ok: true,
      message: "You're checked in.",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/volunteer", "layout");

    revalidatePath.mockClear();
    expect(await checkInAction(null, form("shift-info-booth"))).toEqual({
      ok: false,
      message: "You've already checked in to this shift.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();

    vi.setSystemTime(new Date("2027-04-17T19:05:00.000Z"));
    expect(await checkOutAction(null, form("shift-info-booth"))).toEqual({
      ok: true,
      message: "You're checked out. An organizer will confirm your hours.",
    });
  });

  it("refuses an organizer and a missing shift id without refreshing", async () => {
    const { checkInAction, checkOutAction } = await import("@/app/volunteer/actions");
    vi.mocked(getCurrentUser).mockResolvedValue(organizer());

    expect((await checkInAction(null, form("shift-info-booth")))?.ok).toBe(false);
    expect(await checkOutAction(null, form()))?.toEqual({
      ok: false,
      message: "This shift no longer exists.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
