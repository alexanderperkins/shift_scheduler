import { describe, expect, it } from "vitest";
import { staffingAfterDraft } from "@/lib/domain/invitation";
import type { Shift } from "@/lib/domain/shift";
import {
  editDraftMessage,
  inviteMessage,
  publishMessage,
  removeMessage,
  respondMessage,
} from "@/lib/organizer/publish-messages";

describe("staffingAfterDraft", () => {
  const shift: Shift = {
    id: "s1",
    eventId: "e1",
    start: "2027-01-01T09:00:00.000Z",
    end: "2027-01-01T10:00:00.000Z",
    minStaff: 2,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: ["vol-a"],
  };

  it("counts people on the shift, pending invitations and the draft's proposals", () => {
    const result = staffingAfterDraft(
      [shift],
      [
        {
          id: "i1",
          shiftId: "s1",
          volunteerId: "vol-b",
          invitedById: "o",
          status: "pending",
          createdAt: shift.start,
          respondedAt: null,
        },
      ],
      [{ shiftId: "s1", volunteerId: "vol-c", reason: "fits" }],
    );

    expect(result.get("s1")).toEqual({ count: 3, minStaff: 2, maxStaff: 3, status: "covered" });
  });

  it("reports an understaffed shift the draft doesn't fill", () => {
    expect(staffingAfterDraft([shift], [], []).get("s1")?.status).toBe("understaffed");
  });
});

describe("organizer messages", () => {
  it("explains each edit result", () => {
    expect(editDraftMessage({ status: "saved" })).toBe("Draft updated.");
    expect(editDraftMessage({ status: "rejected", rejection: "not-available" })).toBe(
      "Can't use that volunteer: Not available for the whole shift.",
    );
    expect(editDraftMessage({ status: "published" })).toMatch(/already published/);
    expect(editDraftMessage({ status: "no-draft" })).toMatch(/no draft/i);
    expect(editDraftMessage({ status: "forbidden" })).toMatch(/Only organizers/);
    expect(editDraftMessage({ status: "not-found" })).toMatch(/no longer/);
  });

  it("explains publishing", () => {
    expect(publishMessage({ status: "published", sent: 1, rejected: [] })).toBe(
      "Published. 1 invitation sent.",
    );
    expect(
      publishMessage({
        status: "published",
        sent: 2,
        rejected: [{ shiftId: "s", volunteerId: "v", reason: "", rejection: "shift-full" }],
      }),
    ).toBe("Published. 2 invitations sent; 1 no longer passed the checks.");
    expect(publishMessage({ status: "already-published" })).toMatch(/already published/);
    expect(publishMessage({ status: "no-draft" })).toMatch(/Draft a schedule first/);
    expect(publishMessage({ status: "forbidden" })).toMatch(/Only organizers/);
  });

  it("explains inviting and removing", () => {
    expect(inviteMessage({ status: "invited" })).toBe("Invitation sent.");
    expect(inviteMessage({ status: "rejected", rejection: "already-invited" })).toBe(
      "Can't invite: Already invited to this shift.",
    );
    expect(removeMessage({ status: "removed" })).toBe("Removed. They have been notified.");
    expect(removeMessage({ status: "blocked", reason: "shift-started" })).toMatch(/started/);
    expect(removeMessage({ status: "blocked", reason: "not-assigned" })).toMatch(/not on/);
  });
});

describe("volunteer messages", () => {
  it("explains each answer", () => {
    expect(respondMessage({ status: "accepted" })).toBe("You're on the shift.");
    expect(respondMessage({ status: "declined" })).toBe("Declined.");
    expect(respondMessage({ status: "blocked", reason: "overlap" })).toMatch(/overlaps/);
    expect(respondMessage({ status: "blocked", reason: "shift-full" })).toMatch(/full/);
    expect(respondMessage({ status: "not-found" })).toMatch(/no longer/);
  });
});
