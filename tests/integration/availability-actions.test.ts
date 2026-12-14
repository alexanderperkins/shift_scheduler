import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));

const { addAvailabilityAction, removeAvailabilityAction } =
  await import("@/app/availability/actions");
const { getAvailabilityRepository } = await import("@/lib/repositories");

const window = { start: "2026-12-21T09:00:00.000Z", end: "2026-12-21T12:00:00.000Z" };

function removeForm(id: string): FormData {
  const form = new FormData();
  form.set("id", id);
  return form;
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  getSessionUserId.mockResolvedValue("vol-ana");
  revalidatePath.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("availability Server Actions", () => {
  it("is forbidden for a signed-out visitor", async () => {
    getSessionUserId.mockResolvedValue(null);

    expect(await addAvailabilityAction(window)).toEqual({ status: "forbidden" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("adds a window for the signed-in volunteer and refreshes the page", async () => {
    const result = await addAvailabilityAction(window);

    expect(result).toMatchObject({ status: "saved", mergedCount: 0 });
    if (result.status !== "saved") return;
    const mine = await getAvailabilityRepository().listByVolunteer("vol-ana");
    expect(mine).toContainEqual({ id: result.id, volunteerId: "vol-ana", ...window });
    expect(revalidatePath).toHaveBeenCalledWith("/availability");
  });

  it("removes the volunteer's own window and refreshes the page", async () => {
    const added = await addAvailabilityAction({
      start: "2026-12-22T09:00:00.000Z",
      end: "2026-12-22T10:00:00.000Z",
    });
    if (added.status !== "saved") throw new Error("expected the window to be saved");
    revalidatePath.mockClear();

    await removeAvailabilityAction(removeForm(added.id));

    const mine = await getAvailabilityRepository().listByVolunteer("vol-ana");
    expect(mine.map((w) => w.id)).not.toContain(added.id);
    expect(revalidatePath).toHaveBeenCalledWith("/availability");
  });

  it("can't remove another volunteer's window", async () => {
    await removeAvailabilityAction(removeForm("avail-ben-fair"));

    expect(await getAvailabilityRepository().listByVolunteer("vol-ben")).toHaveLength(1);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns field errors and refreshes nothing for invalid input", async () => {
    expect(await addAvailabilityAction({ start: window.end, end: window.start })).toEqual({
      status: "invalid",
      errors: { end: "End must be after start." },
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([null, "text", ["a"]])("treats a non-object payload (%j) as empty input", async (raw) => {
    expect(await addAvailabilityAction(raw)).toEqual({
      status: "invalid",
      errors: { start: "Start time is required.", end: "End time is required." },
    });
  });

  it("lets an organizer save their own window, but not remove a volunteer's", async () => {
    getSessionUserId.mockResolvedValue("user-organizer");

    expect(await addAvailabilityAction(window)).toMatchObject({ status: "saved" });
    expect(await getAvailabilityRepository().listByVolunteer("user-organizer")).toHaveLength(1);
    await removeAvailabilityAction(removeForm("avail-ana-fair"));
    const anas = await getAvailabilityRepository().listByVolunteer("vol-ana");
    expect(anas.map((w) => w.id)).toContain("avail-ana-fair");
  });
});
