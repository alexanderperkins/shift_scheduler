import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { OrgEvent } from "@/lib/domain/event";
import type { Shift } from "@/lib/domain/shift";
import { myUpcomingShifts, volunteerShiftRows } from "@/lib/volunteer/volunteer-shift-rows";

const ME = "vol-a";
const NOW = "2026-12-05T12:00:00.000Z";
const events: OrgEvent[] = [
  { id: "fair", orgId: "org-1", name: "Spring Fair", category: "COMMUNITY", address: null },
];
const PAST_END = "2026-12-05T10:00:00.000Z";

function attendance(id: string, overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id,
    volunteerId: ME,
    shiftId: "s1",
    checkIn: "2026-12-05T08:00:00.000Z",
    checkOut: PAST_END,
    confirmed: true,
    ...overrides,
  };
}

function makeShift(id: string, start: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "fair",
    start,
    end: "2026-12-05T20:00:00.000Z",
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: [],
    ...overrides,
  };
}

describe("volunteerShiftRows attendance", () => {
  const START = "2026-12-05T12:10:00.000Z";
  const mine = (overrides: Partial<Shift> = {}) =>
    makeShift("s1", START, { assignedVolunteerIds: [ME], ...overrides });
  const open = (overrides: Partial<AttendanceRecord> = {}) =>
    attendance("r1", {
      checkIn: "2026-12-05T11:58:00.000Z",
      checkOut: null,
      confirmed: false,
      ...overrides,
    });

  it("offers check-in on my shift once the window opens, 15 minutes before start", () => {
    const [row] = volunteerShiftRows([mine()], events, ME, NOW);

    expect(row).toMatchObject({ checkedIn: false, attendanceAction: "check-in" });
  });

  it("offers nothing more than 15 minutes before start", () => {
    const [row] = volunteerShiftRows(
      [mine({ start: "2026-12-05T12:16:00.000Z" })],
      events,
      ME,
      NOW,
    );

    expect(row).toMatchObject({ checkedIn: false, attendanceAction: null });
  });

  it("offers check-out once I have checked in", () => {
    const [row] = volunteerShiftRows([mine()], events, ME, NOW, [open()]);

    expect(row).toMatchObject({ checkedIn: true, attendanceAction: "check-out" });
  });

  it("offers nothing after I checked out", () => {
    const [row] = volunteerShiftRows([mine()], events, ME, NOW, [open({ checkOut: NOW })]);

    expect(row).toMatchObject({ checkedIn: true, attendanceAction: null });
  });

  it("still offers check-out on an ended shift I forgot to check out of", () => {
    const [row] = volunteerShiftRows(
      [mine({ start: "2026-12-05T08:00:00.000Z", end: PAST_END })],
      events,
      ME,
      NOW,
      [open({ checkIn: "2026-12-05T08:00:00.000Z" })],
    );

    expect(row).toMatchObject({ ended: true, checkedIn: true, attendanceAction: "check-out" });
  });

  it("ignores another volunteer's record and offers nothing on shifts that aren't mine", () => {
    const rows = volunteerShiftRows(
      [mine(), makeShift("s2", START, { assignedVolunteerIds: ["vol-b"] })],
      events,
      ME,
      NOW,
      [open({ volunteerId: "vol-b" }), open({ id: "r2", volunteerId: "vol-b", shiftId: "s2" })],
    );

    expect(rows.map((r) => [r.shiftId, r.checkedIn, r.attendanceAction])).toEqual([
      ["s1", false, "check-in"],
      ["s2", false, null],
    ]);
  });
});

describe("volunteerShiftRows", () => {
  it("gives each shift its event name, spots left and whether it is mine, started, cancelled or ended", () => {
    const rows = volunteerShiftRows(
      [
        makeShift("open", "2026-12-05T13:00:00.000Z", { assignedVolunteerIds: ["vol-b"] }),
        makeShift("mine", "2026-12-05T11:00:00.000Z", { assignedVolunteerIds: [ME] }),
      ],
      events,
      ME,
      NOW,
    );

    expect(rows).toEqual([
      {
        shiftId: "mine",
        eventName: "Spring Fair",
        address: null,
        start: "2026-12-05T11:00:00.000Z",
        end: "2026-12-05T20:00:00.000Z",
        spotsLeft: 2,
        mine: true,
        started: true,
        cancelled: false,
        ended: false,
        hours: null,
        checkedIn: false,
        attendanceAction: "check-in",
      },
      {
        shiftId: "open",
        eventName: "Spring Fair",
        address: null,
        start: "2026-12-05T13:00:00.000Z",
        end: "2026-12-05T20:00:00.000Z",
        spotsLeft: 2,
        mine: false,
        started: false,
        cancelled: false,
        ended: false,
        hours: null,
        checkedIn: false,
        attendanceAction: null,
      },
    ]);
  });

  it("marks a shift starting exactly now as started", () => {
    const [row] = volunteerShiftRows([makeShift("s1", NOW)], events, ME, NOW);

    expect(row.started).toBe(true);
  });

  it("never reports fewer than zero spots for an overstaffed shift", () => {
    const [row] = volunteerShiftRows(
      [
        makeShift("s1", "2026-12-05T13:00:00.000Z", {
          maxStaff: 1,
          assignedVolunteerIds: ["b", "c"],
        }),
      ],
      events,
      ME,
      NOW,
    );

    expect(row.spotsLeft).toBe(0);
  });

  it("leaves out cancelled shifts I'm not on and orders by start, then id", () => {
    const rows = volunteerShiftRows(
      [
        makeShift("b", "2026-12-05T13:00:00.000Z"),
        makeShift("gone", "2026-12-05T12:30:00.000Z", { cancelled: true }),
        makeShift("a", "2026-12-05T13:00:00.000Z"),
        makeShift("early", "2026-12-05T09:00:00.000Z"),
      ],
      events,
      ME,
      NOW,
    );

    expect(rows.map((r) => r.shiftId)).toEqual(["early", "a", "b"]);
  });

  it("keeps a cancelled shift I'm on, marked cancelled, so I can see it was called off", () => {
    const rows = volunteerShiftRows(
      [
        makeShift("called-off", "2026-12-05T13:00:00.000Z", {
          cancelled: true,
          assignedVolunteerIds: [ME],
        }),
      ],
      events,
      ME,
      NOW,
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      shiftId: "called-off",
      mine: true,
      cancelled: true,
      ended: false,
    });
  });

  it("keeps my ended shifts, marked ended, and leaves out ended shifts I wasn't on", () => {
    const rows = volunteerShiftRows(
      [
        makeShift("my-past", "2026-12-05T08:00:00.000Z", {
          end: "2026-12-05T10:00:00.000Z",
          assignedVolunteerIds: [ME],
        }),
        makeShift("their-past", "2026-12-05T08:00:00.000Z", {
          end: "2026-12-05T10:00:00.000Z",
          assignedVolunteerIds: ["vol-b"],
        }),
        makeShift("later", "2026-12-05T13:00:00.000Z"),
      ],
      events,
      ME,
      NOW,
    );

    expect(rows.map((r) => [r.shiftId, r.ended])).toEqual([
      ["my-past", true],
      ["later", false],
    ]);
  });

  it("marks a shift ending exactly now as ended (shifts are half-open)", () => {
    const [row] = volunteerShiftRows(
      [makeShift("s1", "2026-12-05T10:00:00.000Z", { end: NOW, assignedVolunteerIds: [ME] })],
      events,
      ME,
      NOW,
    );

    expect(row.ended).toBe(true);
  });

  it("leaves out a cancelled shift I was on once it has ended", () => {
    const rows = volunteerShiftRows(
      [
        makeShift("s1", "2026-12-05T08:00:00.000Z", {
          end: "2026-12-05T10:00:00.000Z",
          cancelled: true,
          assignedVolunteerIds: [ME],
        }),
      ],
      events,
      ME,
      NOW,
    );

    expect(rows).toEqual([]);
  });

  it("leaves out shifts whose event is not in the list", () => {
    const rows = volunteerShiftRows(
      [makeShift("s1", "2026-12-05T13:00:00.000Z", { eventId: "unknown" })],
      events,
      ME,
      NOW,
    );

    expect(rows).toEqual([]);
  });

  it("never includes other volunteers' ids", () => {
    const rows = volunteerShiftRows(
      [makeShift("s1", "2026-12-05T13:00:00.000Z", { assignedVolunteerIds: ["vol-secret"] })],
      events,
      ME,
      NOW,
    );

    expect(rows[0]).not.toHaveProperty("assignedVolunteerIds");
    expect(JSON.stringify(rows)).not.toContain("vol-secret");
  });

  it("carries the event's address", () => {
    const withAddress: OrgEvent[] = [{ ...events[0], address: "360 Huntington Ave" }];

    const [row] = volunteerShiftRows(
      [makeShift("s1", "2026-12-05T13:00:00.000Z")],
      withAddress,
      ME,
      NOW,
    );

    expect(row.address).toBe("360 Huntington Ave");
  });

  it.each([
    ["confirmed", [attendance("r1")]],
    ["pending", [attendance("r1", { confirmed: false })]],
    ["not-checked-in", []],
  ] as const)(
    "gives my ended shift an hours status of %s from my attendance",
    (status, records) => {
      const [row] = volunteerShiftRows(
        [
          makeShift("s1", "2026-12-05T08:00:00.000Z", {
            end: PAST_END,
            assignedVolunteerIds: [ME],
          }),
        ],
        events,
        ME,
        NOW,
        records,
      );

      expect(row.hours).toBe(status);
    },
  );

  it("gives no hours status to a shift that hasn't ended, even with a confirmed record", () => {
    const [row] = volunteerShiftRows(
      [makeShift("s1", "2026-12-05T11:00:00.000Z", { assignedVolunteerIds: [ME] })],
      events,
      ME,
      NOW,
      [attendance("r1")],
    );

    expect(row.hours).toBeNull();
  });

  it("does not let another volunteer's attendance set my hours or leave the function", () => {
    const rows = volunteerShiftRows(
      [
        makeShift("s1", "2026-12-05T08:00:00.000Z", {
          end: PAST_END,
          assignedVolunteerIds: [ME, "vol-secret"],
        }),
      ],
      events,
      ME,
      NOW,
      [attendance("att-secret", { volunteerId: "vol-secret" })],
    );

    expect(rows[0].hours).toBe("not-checked-in");
    expect(JSON.stringify(rows)).not.toContain("vol-secret");
    expect(JSON.stringify(rows)).not.toContain("att-secret");
  });
});

describe("myUpcomingShifts", () => {
  it("keeps only my shifts that haven't ended, soonest first, including one in progress", () => {
    const rows = volunteerShiftRows(
      [
        makeShift("later", "2026-12-05T15:00:00.000Z", { assignedVolunteerIds: [ME] }),
        makeShift("open", "2026-12-05T13:00:00.000Z", { assignedVolunteerIds: ["vol-b"] }),
        makeShift("ended", "2026-12-05T08:00:00.000Z", {
          end: PAST_END,
          assignedVolunteerIds: [ME],
        }),
        makeShift("in-progress", "2026-12-05T11:00:00.000Z", { assignedVolunteerIds: [ME] }),
        makeShift("soon", "2026-12-05T13:00:00.000Z", { assignedVolunteerIds: [ME] }),
      ],
      events,
      ME,
      NOW,
    );

    expect(myUpcomingShifts(rows).map((r) => r.shiftId)).toEqual(["in-progress", "soon", "later"]);
  });

  it("keeps a cancelled shift of mine that hasn't ended, so I see it was called off", () => {
    const rows = volunteerShiftRows(
      [
        makeShift("called-off", "2026-12-05T13:00:00.000Z", {
          cancelled: true,
          assignedVolunteerIds: [ME],
        }),
      ],
      events,
      ME,
      NOW,
    );

    expect(myUpcomingShifts(rows)).toEqual([expect.objectContaining({ cancelled: true })]);
  });

  it("is empty when I'm on no upcoming shift", () => {
    const rows = volunteerShiftRows(
      [makeShift("open", "2026-12-05T13:00:00.000Z")],
      events,
      ME,
      NOW,
    );

    expect(myUpcomingShifts(rows)).toEqual([]);
  });
});
