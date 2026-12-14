import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { OrgEvent } from "@/lib/domain/event";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";
import { createInMemoryAttendanceRepository } from "@/lib/repositories/in-memory-attendance-repository";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";
import { createInMemoryShiftRepository } from "@/lib/repositories/in-memory-shift-repository";
import { loadMyShifts, type MyShiftsDeps } from "@/lib/volunteer/my-shifts-service";
import { signUpForShift, withdrawFromShift } from "@/lib/volunteer/signup-service";
import { orgAdmin, organizer, signedOut, volunteer } from "../helpers/users";

const ME = "vol-a";
const OTHER = "vol-b";
const NOW = new Date("2026-12-10T12:00:00.000Z");

const events: OrgEvent[] = [
  { id: "fair", orgId: "org-1", name: "Fair", category: "COMMUNITY", address: "1 Main St" },
  { id: "elsewhere", orgId: "org-2", name: "Elsewhere", category: "OTHER", address: null },
];

function shift(id: string, day: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "fair",
    start: `${day}T09:00:00.000Z`,
    end: `${day}T11:00:00.000Z`,
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: [],
    ...overrides,
  };
}

const seed: Shift[] = [
  shift("mine-next", "2026-12-12", { assignedVolunteerIds: [ME] }),
  shift("mine-past", "2026-12-01", { assignedVolunteerIds: [ME] }),
  shift("mine-past-confirmed", "2026-12-02", { assignedVolunteerIds: [ME] }),
  shift("shared", "2026-12-13", { assignedVolunteerIds: [ME, OTHER] }),
  shift("theirs", "2026-12-14", { assignedVolunteerIds: [OTHER] }),
  shift("open", "2026-12-15"),
  shift("other-org", "2026-12-16", { eventId: "elsewhere", assignedVolunteerIds: [ME] }),
];

const attendance: AttendanceRecord[] = [
  {
    id: "att-1",
    volunteerId: ME,
    shiftId: "mine-past-confirmed",
    checkIn: "2026-12-02T09:00:00.000Z",
    checkOut: "2026-12-02T11:00:00.000Z",
    confirmed: true,
  },
];

function setup(user: CurrentUser | null = volunteer(ME, "org-1")): MyShiftsDeps {
  return {
    user,
    events: createInMemoryEventRepository(events),
    shifts: createInMemoryShiftRepository(seed),
    attendance: createInMemoryAttendanceRepository(attendance),
    now: () => NOW,
  };
}

async function shiftIdsFor(deps: MyShiftsDeps): Promise<string[]> {
  const result = await loadMyShifts(deps);
  if (result.status !== "ok") throw new Error(`expected ok, got ${result.status}`);
  return result.rows.map((row) => row.shiftId);
}

describe("loadMyShifts", () => {
  it.each([
    ["a signed-out visitor", signedOut],
    ["an organizer", organizer("user-organizer", "org-1")],
    ["an org admin", orgAdmin("user-admin", "org-1")],
  ])("forbids %s", async (_label, user) => {
    expect(await loadMyShifts(setup(user))).toEqual({ status: "forbidden" });
  });

  it("lists the volunteer's own shifts, upcoming first, then past", async () => {
    expect(await shiftIdsFor(setup())).toEqual([
      "mine-next",
      "shared",
      "mine-past-confirmed",
      "mine-past",
    ]);
  });

  it("never returns another volunteer's shifts", async () => {
    const mine = await shiftIdsFor(setup());
    const theirs = await shiftIdsFor(setup(volunteer(OTHER, "org-1")));

    expect(mine).not.toContain("theirs");
    expect(theirs).toEqual(["shared", "theirs"]);
    const result = await loadMyShifts(setup());
    expect(JSON.stringify(result)).not.toContain(OTHER);
  });

  it("returns an empty list for a volunteer with no assignments", async () => {
    expect(await shiftIdsFor(setup(volunteer("vol-new", "org-1")))).toEqual([]);
  });

  it("leaves out shifts in orgs where the user isn't a volunteer", async () => {
    const ids = await shiftIdsFor(setup());

    expect(ids).not.toContain("other-org");
  });

  it("includes shifts from every org the user volunteers in", async () => {
    const both: CurrentUser = {
      id: ME,
      name: ME,
      memberships: [
        { orgId: "org-1", role: "VOLUNTEER" },
        { orgId: "org-2", role: "VOLUNTEER" },
      ],
      orgId: "org-1",
      role: "VOLUNTEER",
    };

    expect(await shiftIdsFor(setup(both))).toContain("other-org");
  });

  it("shows the hours status of past shifts from the attendance records", async () => {
    const result = await loadMyShifts(setup());
    if (result.status !== "ok") throw new Error("expected ok");
    const status = (id: string) => result.rows.find((row) => row.shiftId === id)?.hoursStatus;

    expect(status("mine-past-confirmed")).toBe("confirmed");
    expect(status("mine-past")).toBe("pending");
    expect(status("mine-next")).toBeNull();
  });

  it("shows a shift after the volunteer signs up and drops it after they withdraw", async () => {
    const deps = setup();

    expect(await shiftIdsFor(deps)).not.toContain("open");

    expect((await signUpForShift(deps, "open")).status).toBe("signed-up");
    expect(await shiftIdsFor(deps)).toContain("open");

    expect((await withdrawFromShift(deps, "open")).status).toBe("withdrawn");
    expect(await shiftIdsFor(deps)).not.toContain("open");
  });
});
