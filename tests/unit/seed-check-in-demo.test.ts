import { describe, expect, it } from "vitest";
import { canCheckIn, canConfirm } from "@/lib/domain/check-in";
import { CHECK_IN_DEMO_EVENT, checkInDemoAt } from "@/lib/repositories/seed-check-in-demo";

const NOW = "2026-12-15T20:47:12.000Z";

describe("checkInDemoAt", () => {
  const load = () => {
    const { shifts, attendance } = checkInDemoAt(NOW);
    return {
      attendance,
      now: shifts.find((s) => s.id === "shift-check-in-now"),
      earlier: shifts.find((s) => s.id === "shift-check-in-earlier"),
    };
  };

  it("puts an in-progress shift around now that Ana can check in to", () => {
    const { now } = load();
    expect(now).toMatchObject({
      eventId: CHECK_IN_DEMO_EVENT.id,
      start: "2026-12-15T20:30:00.000Z",
      end: "2026-12-15T23:30:00.000Z",
      assignedVolunteerIds: ["vol-ana"],
      cancelled: false,
    });
    expect(
      now &&
        canCheckIn(
          { volunteerId: "vol-ana", shift: now, attendance: null },
          { id: "vol-ana" },
          NOW,
        ),
    ).toEqual({ allowed: true });
  });

  it("puts an ended shift before it with Ana's checked-out, unconfirmed record", () => {
    const { earlier, attendance } = load();
    expect(earlier).toMatchObject({
      start: "2026-12-15T16:30:00.000Z",
      end: "2026-12-15T19:30:00.000Z",
      assignedVolunteerIds: ["vol-ana"],
    });
    expect(attendance).toEqual([
      {
        id: "att-check-in-earlier",
        volunteerId: "vol-ana",
        shiftId: "shift-check-in-earlier",
        checkIn: "2026-12-15T16:25:00.000Z",
        checkOut: "2026-12-15T19:32:00.000Z",
        confirmed: false,
      },
    ]);
    expect(canConfirm(attendance[0])).toEqual({ allowed: true });
  });
});
