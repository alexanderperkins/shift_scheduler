import {
  validateDraft,
  type DraftValidation,
  type DraftValidationInput,
  type ProposedAssignment,
} from "@/lib/domain/draft";
import type { Shift } from "@/lib/domain/shift";
import { checkSignup, type SignupCheck } from "@/lib/domain/signup";
import { staffingStatus, type StaffingStatus } from "@/lib/domain/staffing-status";

export type InvitationStatus = "pending" | "accepted" | "declined";

/**
 * An organizer's invitation for a volunteer to work a shift (issue #17). Publishing a draft and
 * inviting by hand both create one; the volunteer is only on the shift once they accept.
 */
export type ShiftInvitation = {
  readonly id: string;
  readonly shiftId: string;
  readonly volunteerId: string;
  readonly invitedById: string;
  readonly status: InvitationStatus;
  /** ISO 8601 UTC. */
  readonly createdAt: string;
  /** ISO 8601 UTC, or null while pending. */
  readonly respondedAt: string | null;
};

/** A read-only notice that an organizer took the volunteer off a shift. */
export type RemovalNotice = {
  readonly id: string;
  readonly volunteerId: string;
  readonly shiftId: string;
  readonly removedById: string;
  /** ISO 8601 UTC. */
  readonly createdAt: string;
  readonly read: boolean;
};

/** Which proposal of a draft an edit is about. */
export type ProposalKey = { readonly shiftId: string; readonly volunteerId: string };

/**
 * The shifts with every pending invitee counted as on the shift, as new values. Pending
 * invitations hold a spot, so staffing and overlap checks treat them like assignments.
 */
export function withPendingInvitations(
  shifts: readonly Shift[],
  invitations: readonly ShiftInvitation[],
): Shift[] {
  return shifts.map((shift) => {
    const invited = invitations
      .filter(
        (i) =>
          i.status === "pending" &&
          i.shiftId === shift.id &&
          !shift.assignedVolunteerIds.includes(i.volunteerId),
      )
      .map((i) => i.volunteerId);
    return invited.length === 0
      ? shift
      : { ...shift, assignedVolunteerIds: [...shift.assignedVolunteerIds, ...invited] };
  });
}

export type InvitationPlanInput = DraftValidationInput & {
  readonly invitations: readonly ShiftInvitation[];
};

/**
 * The one check behind every invitation (publish, replace, invite by hand): validateDraft with
 * pending invitations counted as assignments, and "already-invited" for someone whose invitation
 * to that shift is still open.
 */
export function planInvitations(input: InvitationPlanInput): DraftValidation {
  const isPending = (p: ProposalKey) =>
    input.invitations.some(
      (i) => i.status === "pending" && i.shiftId === p.shiftId && i.volunteerId === p.volunteerId,
    );
  const result = validateDraft({
    ...input,
    shifts: withPendingInvitations(input.shifts, input.invitations),
  });
  return {
    accepted: result.accepted,
    rejected: result.rejected.map((r) =>
      r.rejection === "already-assigned" && isPending(r)
        ? { ...r, rejection: "already-invited" }
        : r,
    ),
  };
}

export type AcceptCheck =
  SignupCheck | { readonly allowed: false; readonly reason: "not-found" | "not-pending" };

/**
 * Whether `volunteerId` may accept `invitation` at `now`. Someone else's invitation is "not-found",
 * so an id reveals nothing. The sign-up rules run again on the real assignments.
 */
export function checkAccept(
  shifts: readonly Shift[],
  invitation: ShiftInvitation | null,
  volunteerId: string,
  now: string,
): AcceptCheck {
  if (!invitation || invitation.volunteerId !== volunteerId) {
    return { allowed: false, reason: "not-found" };
  }
  if (invitation.status !== "pending") return { allowed: false, reason: "not-pending" };
  return checkSignup(shifts, volunteerId, invitation.shiftId, now);
}

export type InboxSummary = {
  /** Pending invitations to shifts that are not cancelled and have not started, in the order given. */
  readonly open: readonly ShiftInvitation[];
  /** Open invitations plus unread notices: the number on the bell. */
  readonly unreadCount: number;
};

/** What the bell shows for one volunteer. */
export function inboxSummary(input: {
  readonly shifts: readonly Shift[];
  readonly invitations: readonly ShiftInvitation[];
  readonly notices: readonly RemovalNotice[];
  readonly now: string;
}): InboxSummary {
  const now = Date.parse(input.now);
  const open = input.invitations.filter((i) => {
    if (i.status !== "pending") return false;
    const shift = input.shifts.find((s) => s.id === i.shiftId);
    return shift !== undefined && !shift.cancelled && Date.parse(shift.start) > now;
  });
  return { open, unreadCount: open.length + input.notices.filter((n) => !n.read).length };
}

function matches(p: ProposedAssignment, key: ProposalKey): boolean {
  return p.shiftId === key.shiftId && p.volunteerId === key.volunteerId;
}

/** The draft's proposals without `key`, as a new list. */
export function removeProposal(
  accepted: readonly ProposedAssignment[],
  key: ProposalKey,
): ProposedAssignment[] {
  return accepted.filter((p) => !matches(p, key));
}

/** The draft's proposals with `key`'s volunteer replaced by `volunteerId`, in place, as a new list. */
export function replaceProposal(
  accepted: readonly ProposedAssignment[],
  key: ProposalKey,
  volunteerId: string,
): ProposedAssignment[] {
  return accepted.map((p) =>
    matches(p, key) ? { shiftId: p.shiftId, volunteerId, reason: "Chosen by the organizer" } : p,
  );
}

export type DraftStaffing = {
  readonly count: number;
  readonly minStaff: number;
  readonly maxStaff: number;
  readonly status: StaffingStatus;
};

/**
 * Each shift's staffing if every pending invitation and every proposal of the draft were
 * accepted: what the review shows next to each proposal.
 */
export function staffingAfterDraft(
  shifts: readonly Shift[],
  invitations: readonly ShiftInvitation[],
  accepted: readonly ProposedAssignment[],
): Map<string, DraftStaffing> {
  const withInvites = withPendingInvitations(shifts, invitations);
  return new Map(
    withInvites.map((shift) => {
      const proposed = accepted
        .filter(
          (p) => p.shiftId === shift.id && !shift.assignedVolunteerIds.includes(p.volunteerId),
        )
        .map((p) => p.volunteerId);
      const assignedVolunteerIds = [...shift.assignedVolunteerIds, ...proposed];
      return [
        shift.id,
        {
          count: assignedVolunteerIds.length,
          minStaff: shift.minStaff,
          maxStaff: shift.maxStaff,
          status: staffingStatus({ ...shift, assignedVolunteerIds }),
        },
      ];
    }),
  );
}
