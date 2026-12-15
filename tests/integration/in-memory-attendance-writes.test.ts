import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { Shift } from "@/lib/domain/shift";
import { createInMemoryAttendanceRepository } from "@/lib/repositories/in-memory-attendance-repository";

const VOL = "vol-a";
const START = "2026-12-05T13:00:00.000Z";
const DURING = "2026-12-05T13:30:00.000Z";

function makeShift(overrides: Partial<Shift> = {}): Shift {
  return {
    id: "s1",
    eventId: "e1",
    start: START,
    end: "2026-12-05T15:00:00.000Z",
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: [VOL],
    ...overrides,
  };
}

function record(id: string, overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id,
    volunteerId: VOL,
    shiftId: "s1",
    checkIn: "2026-12-05T12:50:00.000Z",
    checkOut: null,
    confirmed: false,
    ...overrides,
  };
}

function makeRepo(seed: AttendanceRecord[] = [], shifts: Shift[] = [makeShift()]) {
  let n = 0;
  return createInMemoryAttendanceRepository(seed, {
    getShift: async (id) => shifts.find((s) => s.id === id) ?? null,
    newId: () => `att-${++n}`,
  });
}

describe("in-memory AttendanceRepository.checkIn", () => {
  it("adds an open record for the volunteer on their shift", async () => {
    const repo = makeRepo();

    expect(await repo.checkIn("s1", VOL, DURING)).toEqual({ allowed: true });
    expect(await repo.listByVolunteer(VOL)).toEqual([
      {
        id: "att-1",
        volunteerId: VOL,
        shiftId: "s1",
        checkIn: DURING,
        checkOut: null,
        confirmed: false,
      },
    ]);
    expect(repo.hasRecord("s1", VOL)).toBe(true);
  });

  it("checks in only once, even when called twice at the same time", async () => {
    const repo = makeRepo();

    const results = await Promise.all([
      repo.checkIn("s1", VOL, DURING),
      repo.checkIn("s1", VOL, DURING),
    ]);

    expect(results).toContainEqual({ allowed: true });
    expect(results).toContainEqual({ allowed: false, reason: "already-checked-in" });
    expect(await repo.listByVolunteer(VOL)).toHaveLength(1);
  });

  it("reports an unknown shift", async () => {
    expect(await makeRepo().checkIn("nope", VOL, DURING)).toEqual({
      allowed: false,
      reason: "unknown-shift",
    });
  });

  it("refuses a volunteer who is not on the shift", async () => {
    const repo = makeRepo();

    expect(await repo.checkIn("s1", "vol-b", DURING)).toEqual({
      allowed: false,
      reason: "not-assigned",
    });
    expect(await repo.listByVolunteer("vol-b")).toEqual([]);
  });

  it("writes nothing when canCheckIn blocks it", async () => {
    const repo = makeRepo();

    expect(await repo.checkIn("s1", VOL, "2026-12-05T12:44:00.000Z")).toEqual({
      allowed: false,
      reason: "too-early",
    });
    expect(repo.hasRecord("s1", VOL)).toBe(false);
  });
});

describe("in-memory AttendanceRepository.checkOut", () => {
  it("sets the check-out on the volunteer's open record", async () => {
    const repo = makeRepo([record("r1")]);

    expect(await repo.checkOut("s1", VOL, "2026-12-05T15:05:00.000Z")).toEqual({ allowed: true });
    expect((await repo.get("r1"))?.checkOut).toBe("2026-12-05T15:05:00.000Z");
  });

  it("reports not-checked-in when there is no record", async () => {
    expect(await makeRepo().checkOut("s1", VOL, DURING)).toEqual({
      allowed: false,
      reason: "not-checked-in",
    });
  });

  it("does not check out twice", async () => {
    const repo = makeRepo([record("r1", { checkOut: "2026-12-05T14:00:00.000Z" })]);

    expect(await repo.checkOut("s1", VOL, DURING)).toEqual({
      allowed: false,
      reason: "already-checked-out",
    });
    expect((await repo.get("r1"))?.checkOut).toBe("2026-12-05T14:00:00.000Z");
  });
});

describe("in-memory AttendanceRepository.confirm", () => {
  it("confirms a checked-out record", async () => {
    const repo = makeRepo([record("r1", { checkOut: "2026-12-05T15:00:00.000Z" })]);

    expect(await repo.confirm("r1", "user-organizer", DURING)).toEqual({ allowed: true });
    expect((await repo.get("r1"))?.confirmed).toBe(true);
  });

  it("refuses an open record and an already confirmed one", async () => {
    const repo = makeRepo([
      record("open"),
      record("done", { shiftId: "s2", checkOut: "2026-12-05T15:00:00.000Z", confirmed: true }),
    ]);

    expect(await repo.confirm("open", "user-organizer", DURING)).toEqual({
      allowed: false,
      reason: "not-checked-out",
    });
    expect(await repo.confirm("done", "user-organizer", DURING)).toEqual({
      allowed: false,
      reason: "already-confirmed",
    });
  });

  it("reports an unknown record", async () => {
    expect(await makeRepo().confirm("nope", "user-organizer", DURING)).toEqual({
      allowed: false,
      reason: "unknown-record",
    });
  });
});

describe("in-memory AttendanceRepository.listByShifts", () => {
  it("returns the records on those shifts only, by check-in then id", async () => {
    const repo = makeRepo([
      record("b", { shiftId: "s2", volunteerId: "vol-b" }),
      record("a", { shiftId: "s1", checkIn: "2026-12-05T13:10:00.000Z" }),
      record("other", { shiftId: "s9" }),
    ]);

    expect((await repo.listByShifts(["s1", "s2"])).map((r) => r.id)).toEqual(["b", "a"]);
    expect(await repo.listByShifts([])).toEqual([]);
  });
});
