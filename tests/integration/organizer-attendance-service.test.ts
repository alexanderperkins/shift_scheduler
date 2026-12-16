import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { OrgEvent } from "@/lib/domain/event";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import {
  confirmAttendance,
  listEventAttendance,
  type OrganizerAttendanceDeps,
} from "@/lib/organizer/attendance-service";
import { createInMemoryAttendanceRepository } from "@/lib/repositories/in-memory-attendance-repository";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import { orgAdmin, organizer, signedOut, volunteer } from "../helpers/users";

const NOW = new Date("2026-12-05T16:00:00.000Z");

const events: OrgEvent[] = [
  { id: "fair", orgId: "org-1", name: "Fair", category: "COMMUNITY", address: null },
  { id: "elsewhere", orgId: "org-2", name: "Elsewhere", category: "OTHER", address: null },
];

function shift(id: string, eventId: string): Shift {
  return {
    id,
    eventId,
    start: "2026-12-05T13:00:00.000Z",
    end: "2026-12-05T15:00:00.000Z",
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: ["vol-a"],
  };
}

function record(
  id: string,
  shiftId: string,
  overrides: Partial<AttendanceRecord> = {},
): AttendanceRecord {
  return {
    id,
    volunteerId: "vol-a",
    shiftId,
    checkIn: "2026-12-05T12:55:00.000Z",
    checkOut: "2026-12-05T15:00:00.000Z",
    confirmed: false,
    ...overrides,
  };
}

function setup(user: CurrentUser | null = organizer("user-organizer", "org-1")) {
  const deps: OrganizerAttendanceDeps = {
    user,
    events: createInMemoryEventRepository(events),
    shifts: createInMemoryShiftRepository([shift("s1", "fair"), shift("s2", "elsewhere")]),
    attendance: createInMemoryAttendanceRepository([
      record("done", "s1"),
      record("open", "s1", { volunteerId: "vol-b", checkOut: null }),
      record("other-org", "s2"),
    ]),
    now: () => NOW,
  };
  return deps;
}

describe("listEventAttendance", () => {
  it.each([
    ["an organizer", organizer("user-organizer", "org-1")],
    ["an org admin", orgAdmin("user-admin", "org-1")],
  ])("lists only the event's records for %s", async (_label, user) => {
    const result = await listEventAttendance(setup(user), "fair");

    expect(result.status).toBe("ok");
    expect(result.status === "ok" && result.records.map((r) => r.id)).toEqual(["done", "open"]);
  });

  it.each([
    ["signed out", signedOut],
    ["a volunteer of the org", volunteer("vol-a", "org-1")],
    ["an organizer of another org", organizer("user-organizer", "org-2")],
  ])("refuses %s", async (_label, user) => {
    expect(await listEventAttendance(setup(user), "fair")).toEqual({ status: "forbidden" });
  });

  it("reports an unknown event", async () => {
    expect(await listEventAttendance(setup(), "missing")).toEqual({ status: "not-found" });
  });
});

describe("confirmAttendance", () => {
  it("confirms a checked-out record on the organizer's event", async () => {
    const deps = setup();

    expect(await confirmAttendance(deps, "done")).toEqual({ status: "confirmed" });
    expect((await deps.attendance.get("done"))?.confirmed).toBe(true);
  });

  it("refuses an organizer of another org and writes nothing", async () => {
    const deps = setup(organizer("user-organizer", "org-2"));

    expect(await confirmAttendance(deps, "done")).toEqual({ status: "forbidden" });
    expect((await deps.attendance.get("done"))?.confirmed).toBe(false);
  });

  it("refuses a volunteer confirming their own hours", async () => {
    const deps = setup(volunteer("vol-a", "org-1"));

    expect(await confirmAttendance(deps, "done")).toEqual({ status: "forbidden" });
    expect((await deps.attendance.get("done"))?.confirmed).toBe(false);
  });

  it("does not confirm a record with no check-out", async () => {
    expect(await confirmAttendance(setup(), "open")).toEqual({
      status: "blocked",
      reason: "not-checked-out",
    });
  });

  it.each([[undefined], [""], ["missing"]])("reports not-found for record id %s", async (id) => {
    expect(await confirmAttendance(setup(), id)).toEqual({ status: "not-found" });
  });
});
