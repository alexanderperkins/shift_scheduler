import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { OrgEvent } from "@/lib/domain/event";
import { myShiftRows, type MyShiftRow } from "@/lib/domain/my-shifts";
import type { Shift } from "@/lib/domain/shift";

const ME = "vol-a";
const OTHER = "vol-b";
const NOW = "2026-12-10T12:00:00.000Z";

const events: OrgEvent[] = [
  { id: "fair", orgId: "org-1", name: "Spring Fair", category: "COMMUNITY", address: "1 Main St" },
  { id: "drive", orgId: "org-1", name: "Food Drive", category: "HEALTH", address: null },
];

function shift(id: string, start: string, end: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "fair",
    start,
    end,
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: [ME],
    ...overrides,
  };
}

function record(shiftId: string, overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id: `att-${shiftId}`,
    volunteerId: ME,
    shiftId,
    checkIn: "2026-12-01T09:00:00.000Z",
    checkOut: "2026-12-01T11:00:00.000Z",
    confirmed: true,
    ...overrides,
  };
}

const past = shift("past", "2026-12-01T09:00:00.000Z", "2026-12-01T11:00:00.000Z");
const upcoming = shift("upcoming", "2026-12-12T09:00:00.000Z", "2026-12-12T11:00:00.000Z");

function rows(
  shifts: readonly Shift[],
  attendance: readonly AttendanceRecord[] = [],
  now = NOW,
): MyShiftRow[] {
  return myShiftRows({ shifts, events, attendance, volunteerId: ME, now });
}

const ids = (list: readonly MyShiftRow[]) => list.map((row) => row.shiftId);

describe("myShiftRows", () => {
  it("lists only shifts the volunteer is assigned to", () => {
    const theirs = shift("theirs", "2026-12-12T13:00:00.000Z", "2026-12-12T15:00:00.000Z", {
      assignedVolunteerIds: [OTHER],
    });
    const nobody = shift("nobody", "2026-12-12T15:00:00.000Z", "2026-12-12T17:00:00.000Z", {
      assignedVolunteerIds: [],
    });

    expect(ids(rows([theirs, upcoming, nobody]))).toEqual(["upcoming"]);
  });

  it("never returns another volunteer's shifts when listing for them", () => {
    const theirs = shift("theirs", "2026-12-12T13:00:00.000Z", "2026-12-12T15:00:00.000Z", {
      assignedVolunteerIds: [OTHER],
    });

    const forOther = myShiftRows({
      shifts: [theirs, upcoming],
      events,
      attendance: [],
      volunteerId: OTHER,
      now: NOW,
    });

    expect(ids(forOther)).toEqual(["theirs"]);
  });

  it("skips shifts whose event isn't given", () => {
    const orphan = shift("orphan", "2026-12-12T13:00:00.000Z", "2026-12-12T15:00:00.000Z", {
      eventId: "elsewhere",
    });

    expect(ids(rows([orphan, upcoming]))).toEqual(["upcoming"]);
  });

  it("carries the event name, address and times", () => {
    const atDrive = shift("drive-1", "2026-12-13T09:00:00.000Z", "2026-12-13T10:00:00.000Z", {
      eventId: "drive",
    });

    const [fair, drive] = rows([upcoming, atDrive]);

    expect(fair).toMatchObject({
      eventName: "Spring Fair",
      address: "1 Main St",
      start: upcoming.start,
      end: upcoming.end,
    });
    expect(drive).toMatchObject({ eventName: "Food Drive", address: null });
  });

  it("lists upcoming shifts soonest first, then past shifts most recent first, ties by id", () => {
    const later = shift("later", "2026-12-20T09:00:00.000Z", "2026-12-20T11:00:00.000Z");
    const soonB = shift("soon-b", "2026-12-11T09:00:00.000Z", "2026-12-11T11:00:00.000Z");
    const soonA = shift("soon-a", "2026-12-11T09:00:00.000Z", "2026-12-11T10:00:00.000Z");
    const older = shift("older", "2026-11-20T09:00:00.000Z", "2026-11-20T11:00:00.000Z");
    const pastB = shift("past-b", "2026-12-05T09:00:00.000Z", "2026-12-05T11:00:00.000Z");
    const pastA = shift("past-a", "2026-12-05T09:00:00.000Z", "2026-12-05T10:00:00.000Z");

    const list = rows([older, later, pastB, soonB, past, soonA, pastA]);

    expect(ids(list)).toEqual(["soon-a", "soon-b", "later", "past-a", "past-b", "past", "older"]);
    expect(list.map((row) => row.timing)).toEqual([
      "upcoming",
      "upcoming",
      "upcoming",
      "past",
      "past",
      "past",
      "past",
    ]);
  });

  it("treats a shift as past once it has ended, and a shift in progress as upcoming", () => {
    const endsNow = shift("ends-now", "2026-12-10T10:00:00.000Z", NOW);
    const inProgress = shift("in-progress", "2026-12-10T11:00:00.000Z", "2026-12-10T13:00:00.000Z");

    const list = rows([endsNow, inProgress]);

    expect(list.find((row) => row.shiftId === "ends-now")?.timing).toBe("past");
    expect(list.find((row) => row.shiftId === "in-progress")?.timing).toBe("upcoming");
  });

  it("marks a past shift confirmed when a confirmed record has a check-in and a check-out", () => {
    expect(rows([past], [record("past")])[0].hoursStatus).toBe("confirmed");
  });

  it("marks a past shift pending with no record, an unconfirmed record, or no check-out", () => {
    expect(rows([past])[0].hoursStatus).toBe("pending");
    expect(rows([past], [record("past", { confirmed: false })])[0].hoursStatus).toBe("pending");
    expect(rows([past], [record("past", { checkOut: null })])[0].hoursStatus).toBe("pending");
  });

  it("is not confirmed by another volunteer's record or a record on another shift", () => {
    const theirs = record("past", { id: "theirs", volunteerId: OTHER });
    const elsewhere = record("upcoming", { id: "elsewhere" });

    expect(rows([past], [theirs, elsewhere])[0].hoursStatus).toBe("pending");
  });

  it("gives upcoming shifts no hours status", () => {
    expect(rows([upcoming], [record("upcoming")])[0].hoursStatus).toBeNull();
  });

  it("lists a cancelled shift as cancelled, with no hours status", () => {
    const cancelledPast = shift("cancelled-past", past.start, past.end, { cancelled: true });
    const cancelledNext = shift("cancelled-next", upcoming.start, upcoming.end, {
      cancelled: true,
    });

    const list = rows([cancelledPast, cancelledNext], [record("cancelled-past")]);

    expect(list).toHaveLength(2);
    for (const row of list) {
      expect(row.cancelled).toBe(true);
      expect(row.hoursStatus).toBeNull();
    }
  });

  it("returns only the documented fields, with no other volunteers' ids or staffing", () => {
    const shared = shift("shared", upcoming.start, upcoming.end, {
      assignedVolunteerIds: [ME, OTHER],
    });

    const [row] = rows([shared]);

    expect(Object.keys(row).sort()).toEqual(
      [
        "address",
        "cancelled",
        "end",
        "eventName",
        "hoursStatus",
        "shiftId",
        "start",
        "timing",
      ].sort(),
    );
    expect(JSON.stringify(row)).not.toContain(OTHER);
  });

  it("does not mutate its inputs", () => {
    const shifts = [upcoming, past];
    const attendance = [record("past")];
    const before = JSON.stringify({ shifts, events, attendance });

    rows(shifts, attendance);

    expect(JSON.stringify({ shifts, events, attendance })).toBe(before);
  });
});
