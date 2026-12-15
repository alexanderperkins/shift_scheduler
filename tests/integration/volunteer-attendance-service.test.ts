import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { OrgEvent } from "@/lib/domain/event";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import { createInMemoryAttendanceRepository } from "@/lib/repositories/in-memory-attendance-repository";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import {
  checkInToShift,
  checkOutOfShift,
  myHoursCsv,
  type VolunteerAttendanceDeps,
} from "@/lib/volunteer/attendance-service";
import { organizer, signedOut, volunteer } from "../helpers/users";

const ME = "vol-a";
const DURING = new Date("2026-12-05T13:30:00.000Z");

const events: OrgEvent[] = [
  { id: "fair", orgId: "org-1", name: "Fair, day 1", category: "COMMUNITY", address: null },
  { id: "elsewhere", orgId: "org-2", name: "Elsewhere", category: "OTHER", address: null },
];

function shift(id: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "fair",
    start: "2026-12-05T13:00:00.000Z",
    end: "2026-12-05T15:00:00.000Z",
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: [ME, "vol-b"],
    ...overrides,
  };
}

function record(id: string, overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id,
    volunteerId: ME,
    shiftId: "past",
    checkIn: "2026-12-04T09:00:00.000Z",
    checkOut: "2026-12-04T10:00:00.000Z",
    confirmed: true,
    ...overrides,
  };
}

function setup(user: CurrentUser | null = volunteer(ME, "org-1"), seed: AttendanceRecord[] = []) {
  const shifts = createInMemoryShiftRepository([
    shift("s1"),
    shift("past", { start: "2026-12-04T09:00:00.000Z", end: "2026-12-04T11:00:00.000Z" }),
    shift("other-org", { eventId: "elsewhere" }),
  ]);
  const deps: VolunteerAttendanceDeps = {
    user,
    events: createInMemoryEventRepository(events),
    shifts,
    attendance: createInMemoryAttendanceRepository(seed, {
      getShift: (id) => shifts.get(id),
      newId: () => "att-new",
    }),
    now: () => DURING,
  };
  return deps;
}

describe("checkInToShift", () => {
  it("checks the current user in to their shift", async () => {
    const deps = setup();

    expect(await checkInToShift(deps, "s1")).toEqual({ status: "checked-in", shiftId: "s1" });
    expect(await deps.attendance.listByVolunteer(ME)).toHaveLength(1);
  });

  it.each([
    ["signed out", signedOut],
    ["an organizer of the org", organizer("user-organizer", "org-1")],
    ["a volunteer of another org", volunteer(ME, "org-2")],
  ])("refuses %s and writes nothing", async (_label, user) => {
    const deps = setup(user);

    expect(await checkInToShift(deps, "s1")).toEqual({ status: "forbidden" });
    expect(await deps.attendance.listByShifts(["s1"])).toEqual([]);
  });

  it.each([[undefined], [""], [42], ["missing"]])(
    "reports not-found for shift id %s",
    async (id) => {
      expect(await checkInToShift(setup(), id)).toEqual({ status: "not-found" });
    },
  );

  it("passes on the block reason", async () => {
    const deps = setup(volunteer("vol-c", "org-1"));

    expect(await checkInToShift(deps, "s1")).toEqual({ status: "blocked", reason: "not-assigned" });
  });
});

describe("checkOutOfShift", () => {
  it("checks the current user out of their own record only", async () => {
    const deps = setup(volunteer(ME, "org-1"), [
      record("mine", {
        shiftId: "s1",
        checkIn: "2026-12-05T12:55:00.000Z",
        checkOut: null,
        confirmed: false,
      }),
      record("theirs", {
        volunteerId: "vol-b",
        shiftId: "s1",
        checkIn: "2026-12-05T12:55:00.000Z",
        checkOut: null,
        confirmed: false,
      }),
    ]);

    expect(await checkOutOfShift(deps, "s1")).toEqual({ status: "checked-out", shiftId: "s1" });
    expect((await deps.attendance.get("mine"))?.checkOut).toBe(DURING.toISOString());
    expect((await deps.attendance.get("theirs"))?.checkOut).toBeNull();
  });

  it("refuses a volunteer of another org", async () => {
    expect(await checkOutOfShift(setup(volunteer(ME, "org-2")), "s1")).toEqual({
      status: "forbidden",
    });
  });

  it("reports not-checked-in", async () => {
    expect(await checkOutOfShift(setup(), "s1")).toEqual({
      status: "blocked",
      reason: "not-checked-in",
    });
  });
});

describe("myHoursCsv", () => {
  it("exports only the current user's confirmed hours, with the event name escaped", async () => {
    const deps = setup(volunteer(ME, "org-1"), [
      record("mine"),
      record("pending", {
        shiftId: "s1",
        checkIn: "2026-12-05T13:00:00.000Z",
        checkOut: "2026-12-05T14:00:00.000Z",
        confirmed: false,
      }),
      record("theirs", { volunteerId: "vol-b" }),
    ]);

    const result = await myHoursCsv(deps);

    expect(result).toEqual({
      status: "ok",
      filename: "service-hours.csv",
      csv:
        "Event,Shift start (UTC),Shift end (UTC),Check-in (UTC),Check-out (UTC),Minutes counted\r\n" +
        '"Fair, day 1",2026-12-04T09:00:00.000Z,2026-12-04T11:00:00.000Z,2026-12-04T09:00:00.000Z,2026-12-04T10:00:00.000Z,60\r\n' +
        "Total,,,,,60\r\n",
    });
  });

  it("refuses a signed-out visitor", async () => {
    expect(await myHoursCsv(setup(signedOut))).toEqual({ status: "forbidden" });
  });
});
