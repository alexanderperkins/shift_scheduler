import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));

const { saveEventAction, saveShiftAction, setShiftCancelledAction } =
  await import("@/app/organizer/actions");
const { getEventRepository, getShiftRepository } = await import("@/lib/repositories");

const validShift = {
  start: "2026-12-07T15:00:00.000Z",
  end: "2026-12-07T18:00:00.000Z",
  minStaff: "1",
  maxStaff: "2",
};

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  revalidatePath.mockClear();
  getSessionUserId.mockResolvedValue("user-organizer");
});
afterEach(() => vi.unstubAllEnvs());

describe("organizer Server Actions", () => {
  it("creates an event in the organizer's own org and refreshes the organizer pages", async () => {
    const result = await saveEventAction(null, { name: "Bake Sale", category: "FUNDRAISING" });

    expect(result.status).toBe("saved");
    if (result.status !== "saved") return;
    expect(await getEventRepository().get(result.id)).toMatchObject({
      orgId: "org-demo",
      name: "Bake Sale",
      address: null,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/organizer", "layout");
  });

  it("returns field errors, saves nothing, and refreshes nothing for an invalid shift", async () => {
    const before = await getShiftRepository().listByEvent("food-drive");

    const result = await saveShiftAction("food-drive", null, { ...validShift, minStaff: "" });

    expect(result).toEqual({ status: "invalid", errors: { minStaff: "Min staff is required." } });
    expect(await getShiftRepository().listByEvent("food-drive")).toEqual(before);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("adds and then edits a shift", async () => {
    const created = await saveShiftAction("food-drive", null, validShift);
    expect(created.status).toBe("saved");
    if (created.status !== "saved") return;

    const edited = await saveShiftAction("food-drive", created.id, {
      ...validShift,
      maxStaff: "5",
    });

    expect(edited).toEqual({ status: "saved", id: created.id });
    expect(await getShiftRepository().get(created.id)).toMatchObject({ maxStaff: 5 });
  });

  it("treats a non-object payload as empty input", async () => {
    const result = await saveShiftAction("food-drive", null, "not an object");

    expect(result.status).toBe("invalid");
  });

  it("cancels and restores a shift from a form post without deleting it", async () => {
    const form = new FormData();
    form.set("shiftId", "shift-setup");
    form.set("cancelled", "true");

    await setShiftCancelledAction(form);
    expect((await getShiftRepository().get("shift-setup"))?.cancelled).toBe(true);

    form.set("cancelled", "false");
    await setShiftCancelledAction(form);
    expect((await getShiftRepository().get("shift-setup"))?.cancelled).toBe(false);
  });

  it("forbids a volunteer on the server, whatever the UI shows", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");
    const before = await getShiftRepository().get("shift-tickets");

    expect(await saveShiftAction("spring-fair", "shift-tickets", validShift)).toEqual({
      status: "forbidden",
    });
    expect(await saveEventAction(null, { name: "Sneaky", category: "OTHER" })).toEqual({
      status: "forbidden",
    });
    const form = new FormData();
    form.set("shiftId", "shift-tickets");
    form.set("cancelled", "true");
    await setShiftCancelledAction(form);

    expect(await getShiftRepository().get("shift-tickets")).toEqual(before);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("forbids a volunteer from creating a shift through the Server Action and saves nothing", async () => {
    getSessionUserId.mockResolvedValue("vol-ana");
    const before = await getShiftRepository().listByEvent("food-drive");

    expect(await saveShiftAction("food-drive", null, validShift)).toEqual({ status: "forbidden" });

    expect(await getShiftRepository().listByEvent("food-drive")).toEqual(before);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("forbids a signed-out visitor from creating a shift through the Server Action", async () => {
    getSessionUserId.mockResolvedValue(null);
    const before = await getShiftRepository().listByEvent("food-drive");

    expect(await saveShiftAction("food-drive", null, validShift)).toEqual({ status: "forbidden" });

    expect(await getShiftRepository().listByEvent("food-drive")).toEqual(before);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
