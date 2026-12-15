import { afterEach, describe, expect, it, vi } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import { hoursStatus } from "@/lib/domain/hours-status";
import { getAttendanceRepository } from "@/lib/repositories";
import { createInMemoryAttendanceRepository } from "@/lib/repositories/in-memory-attendance-repository";
import { seedAttendance } from "@/lib/repositories/seed-attendance";
import { seedShifts } from "@/lib/repositories/seed-shifts";

function record(id: string, overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id,
    volunteerId: "v1",
    shiftId: "s1",
    checkIn: "2026-12-01T09:00:00.000Z",
    checkOut: "2026-12-01T11:00:00.000Z",
    confirmed: true,
    ...overrides,
  };
}

describe("in-memory AttendanceRepository.listByVolunteer", () => {
  const repo = createInMemoryAttendanceRepository([
    record("later", { checkIn: "2026-12-02T09:00:00.000Z" }),
    record("theirs", { volunteerId: "v2" }),
    record("b"),
    record("a"),
  ]);

  it("returns only the volunteer's records, ordered by check-in then id", async () => {
    const ids = (await repo.listByVolunteer("v1")).map((r) => r.id);

    expect(ids).toEqual(["a", "b", "later"]);
  });

  it("returns nothing for a volunteer with no records", async () => {
    expect(await repo.listByVolunteer("nobody")).toEqual([]);
  });

  it("does not let callers alter stored records by mutating the result", async () => {
    const [first] = await repo.listByVolunteer("v1");
    (first as { confirmed: boolean }).confirmed = false;

    const [again] = await repo.listByVolunteer("v1");
    expect(again.confirmed).toBe(true);
  });

  it("is not affected by later mutation of the seed array", async () => {
    const seed = [record("a")];
    const fromSeed = createInMemoryAttendanceRepository(seed);
    seed.push(record("b"));

    expect(await fromSeed.listByVolunteer("v1")).toHaveLength(1);
  });
});

describe("seed attendance", () => {
  it("is on seeded shifts the volunteer is assigned to", () => {
    for (const r of seedAttendance) {
      const shift = seedShifts.find((s) => s.id === r.shiftId);
      expect(shift?.assignedVolunteerIds).toContain(r.volunteerId);
    }
  });

  it("gives vol-ana a confirmed and a pending shift, so both badges show in the demo", () => {
    const ana = seedAttendance.filter((r) => r.volunteerId === "vol-ana");

    expect(hoursStatus(ana, "vol-ana", "shift-setup")).toBe("confirmed");
    expect(hoursStatus(ana, "vol-ana", "shift-tickets")).toBe("pending");
  });

  it("confirms vol-ben on a shift vol-ana is also on, so a leak would change her badge", () => {
    expect(hoursStatus(seedAttendance, "vol-ben", "shift-tickets")).toBe("confirmed");
  });
});

describe("getAttendanceRepository", () => {
  const cache = globalThis as { attendanceRepository?: unknown };
  afterEach(() => {
    delete cache.attendanceRepository;
    vi.unstubAllEnvs();
  });

  it("serves the seed attendance without a database", async () => {
    vi.stubEnv("DATABASE_URL", "");
    delete cache.attendanceRepository;

    expect(await getAttendanceRepository().listByVolunteer("vol-ana")).toEqual(
      seedAttendance.filter((r) => r.volunteerId === "vol-ana"),
    );
  });

  it("returns no records with a database, since there is no attendance table until #18", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://unused.invalid/db");
    delete cache.attendanceRepository;

    expect(await getAttendanceRepository().listByVolunteer("vol-ana")).toEqual([]);
  });
});
