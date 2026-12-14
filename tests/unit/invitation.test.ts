import { describe, expect, it } from "vitest";
import type { AvailabilityWindow } from "@/lib/domain/availability";
import type { ProposedAssignment } from "@/lib/domain/draft";
import {
  checkAccept,
  inboxSummary,
  planInvitations,
  removeProposal,
  replaceProposal,
  withPendingInvitations,
  type RemovalNotice,
  type ShiftInvitation,
} from "@/lib/domain/invitation";
import type { Shift } from "@/lib/domain/shift";

const DAY = "2026-12-05";
const EVENT = "evt-1";
const at = (hhmm: string) => `${DAY}T${hhmm}:00.000Z`;
const BEFORE = "2026-12-01T00:00:00.000Z";

function makeShift(
  id: string,
  start: string,
  end: string,
  volunteerIds: readonly string[] = [],
  overrides: Partial<Shift> = {},
): Shift {
  return {
    id,
    eventId: EVENT,
    start: at(start),
    end: at(end),
    minStaff: 1,
    maxStaff: 2,
    cancelled: false,
    assignedVolunteerIds: volunteerIds,
    ...overrides,
  };
}

function invitation(
  id: string,
  shiftId: string,
  volunteerId: string,
  status: ShiftInvitation["status"] = "pending",
): ShiftInvitation {
  return {
    id,
    shiftId,
    volunteerId,
    invitedById: "org-1",
    status,
    createdAt: BEFORE,
    respondedAt: status === "pending" ? null : BEFORE,
  };
}

function propose(shiftId: string, volunteerId: string): ProposedAssignment {
  return { shiftId, volunteerId, reason: `${volunteerId} fits` };
}

const ALL_DAY: readonly AvailabilityWindow[] = ["vol-a", "vol-b", "vol-c"].map((volunteerId) => ({
  volunteerId,
  start: at("00:00"),
  end: at("23:59"),
}));

function plan(
  shifts: readonly Shift[],
  invitations: readonly ShiftInvitation[],
  proposed: readonly ProposedAssignment[],
) {
  return planInvitations({
    eventId: EVENT,
    shifts,
    invitations,
    availability: ALL_DAY,
    volunteerIds: ["vol-a", "vol-b", "vol-c"],
    proposed,
    now: BEFORE,
  });
}

describe("withPendingInvitations", () => {
  it("counts pending invitees as on the shift, and ignores answered invitations", () => {
    const shifts = [makeShift("s1", "09:00", "11:00", ["vol-a"])];
    const result = withPendingInvitations(shifts, [
      invitation("i1", "s1", "vol-b"),
      invitation("i2", "s1", "vol-c", "declined"),
    ]);

    expect(result[0].assignedVolunteerIds).toEqual(["vol-a", "vol-b"]);
    expect(shifts[0].assignedVolunteerIds).toEqual(["vol-a"]);
  });
});

describe("planInvitations", () => {
  it("accepts a volunteer who passes every sign-up check", () => {
    const result = plan([makeShift("s1", "09:00", "11:00")], [], [propose("s1", "vol-a")]);

    expect(result.accepted).toEqual([propose("s1", "vol-a")]);
    expect(result.rejected).toEqual([]);
  });

  it("rejects a volunteer who already has a pending invitation to the shift", () => {
    const result = plan(
      [makeShift("s1", "09:00", "11:00")],
      [invitation("i1", "s1", "vol-a")],
      [propose("s1", "vol-a")],
    );

    expect(result.rejected).toEqual([{ ...propose("s1", "vol-a"), rejection: "already-invited" }]);
  });

  it("still rejects someone already on the shift as already assigned", () => {
    const result = plan(
      [makeShift("s1", "09:00", "11:00", ["vol-a"])],
      [],
      [propose("s1", "vol-a")],
    );

    expect(result.rejected[0].rejection).toBe("already-assigned");
  });

  it("counts pending invitations toward maxStaff, so a shift can't be over-invited", () => {
    const result = plan(
      [makeShift("s1", "09:00", "11:00", ["vol-a"])],
      [invitation("i1", "s1", "vol-b")],
      [propose("s1", "vol-c")],
    );

    expect(result.rejected[0].rejection).toBe("shift-full");
  });

  it("rejects an invitation that overlaps a shift the volunteer is already invited to", () => {
    const result = plan(
      [makeShift("s1", "09:00", "11:00"), makeShift("s2", "10:00", "12:00")],
      [invitation("i1", "s1", "vol-a")],
      [propose("s2", "vol-a")],
    );

    expect(result.rejected[0]).toMatchObject({ rejection: "overlap", conflictingShiftIds: ["s1"] });
  });

  it("frees the spot of a declined invitation", () => {
    const result = plan(
      [makeShift("s1", "09:00", "11:00", ["vol-a"])],
      [invitation("i1", "s1", "vol-b", "declined")],
      [propose("s1", "vol-b")],
    );

    expect(result.accepted).toEqual([propose("s1", "vol-b")]);
  });
});

describe("checkAccept", () => {
  const shifts = [makeShift("s1", "09:00", "11:00"), makeShift("s2", "10:00", "12:00", ["vol-a"])];

  it("allows the invited volunteer to accept a pending invitation that still passes the checks", () => {
    expect(
      checkAccept(
        [makeShift("s1", "09:00", "11:00")],
        invitation("i1", "s1", "vol-a"),
        "vol-a",
        BEFORE,
      ),
    ).toEqual({
      allowed: true,
    });
  });

  it("hides another volunteer's invitation as not found", () => {
    expect(checkAccept(shifts, invitation("i1", "s1", "vol-a"), "vol-b", BEFORE)).toEqual({
      allowed: false,
      reason: "not-found",
    });
    expect(checkAccept(shifts, null, "vol-a", BEFORE)).toEqual({
      allowed: false,
      reason: "not-found",
    });
  });

  it("refuses an invitation that was already answered", () => {
    expect(
      checkAccept(shifts, invitation("i1", "s1", "vol-a", "declined"), "vol-a", BEFORE),
    ).toEqual({ allowed: false, reason: "not-pending" });
  });

  it("re-runs the sign-up checks: a shift they took since then that overlaps blocks it", () => {
    expect(checkAccept(shifts, invitation("i1", "s1", "vol-a"), "vol-a", BEFORE)).toEqual({
      allowed: false,
      reason: "overlap",
      conflictingShiftIds: ["s2"],
    });
  });

  it("refuses once the shift has started", () => {
    expect(checkAccept(shifts, invitation("i1", "s1", "vol-b"), "vol-b", at("09:00"))).toEqual({
      allowed: false,
      reason: "shift-started",
    });
  });
});

describe("inboxSummary", () => {
  const notice: RemovalNotice = {
    id: "n1",
    volunteerId: "vol-a",
    shiftId: "s3",
    removedById: "org-1",
    createdAt: BEFORE,
    read: false,
  };

  it("lists open invitations and counts them with unread notices", () => {
    const shifts = [
      makeShift("s1", "09:00", "11:00"),
      makeShift("s2", "12:00", "13:00", [], { cancelled: true }),
      makeShift("s3", "14:00", "15:00"),
    ];
    const summary = inboxSummary({
      shifts,
      invitations: [
        invitation("i1", "s1", "vol-a"),
        invitation("i2", "s2", "vol-a"),
        invitation("i3", "s3", "vol-a", "accepted"),
      ],
      notices: [notice, { ...notice, id: "n2", read: true }],
      now: BEFORE,
    });

    expect(summary.open.map((i) => i.id)).toEqual(["i1"]);
    expect(summary.unreadCount).toBe(2);
  });

  it("drops invitations to shifts that have started", () => {
    const summary = inboxSummary({
      shifts: [makeShift("s1", "09:00", "11:00")],
      invitations: [invitation("i1", "s1", "vol-a")],
      notices: [],
      now: at("10:00"),
    });

    expect(summary.open).toEqual([]);
    expect(summary.unreadCount).toBe(0);
  });
});

describe("draft edits", () => {
  const accepted = [propose("s1", "vol-a"), propose("s2", "vol-b")];

  it("removes one proposal and keeps the rest in order", () => {
    expect(removeProposal(accepted, { shiftId: "s1", volunteerId: "vol-a" })).toEqual([
      propose("s2", "vol-b"),
    ]);
    expect(accepted).toHaveLength(2);
  });

  it("replaces the volunteer of one proposal, in place, with a note", () => {
    expect(replaceProposal(accepted, { shiftId: "s1", volunteerId: "vol-a" }, "vol-c")).toEqual([
      { shiftId: "s1", volunteerId: "vol-c", reason: "Chosen by the organizer" },
      propose("s2", "vol-b"),
    ]);
  });

  it("leaves the list unchanged when the proposal is not in it", () => {
    expect(removeProposal(accepted, { shiftId: "s9", volunteerId: "vol-a" })).toEqual(accepted);
    expect(replaceProposal(accepted, { shiftId: "s9", volunteerId: "vol-a" }, "vol-c")).toEqual(
      accepted,
    );
  });
});
