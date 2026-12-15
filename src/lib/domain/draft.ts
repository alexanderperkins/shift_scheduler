import { isAvailable, type AvailabilityWindow } from "@/lib/domain/availability";
import type { Shift } from "@/lib/domain/shift";
import { checkSignup, type SignupBlockReason } from "@/lib/domain/signup";

/** One assignment the AI proposes, with the reason it gave. */
export type ProposedAssignment = {
  readonly shiftId: string;
  readonly volunteerId: string;
  readonly reason: string;
};

/**
 * Why a proposed assignment was rejected: the manual signup rules, plus availability, plus
 * "not-volunteer" for anyone who is not a volunteer of the event's org.
 */
export type DraftRejectionReason =
  | SignupBlockReason
  | "not-volunteer"
  | "not-available"
  /** Set by planInvitations (#17): their invitation to this shift is still open. */
  | "already-invited";

const REJECTION_REASONS: Record<DraftRejectionReason, true> = {
  "unknown-shift": true,
  "shift-cancelled": true,
  "shift-started": true,
  "already-assigned": true,
  "shift-full": true,
  overlap: true,
  "not-volunteer": true,
  "not-available": true,
  "already-invited": true,
};

/** True for a reason validateDraft or planInvitations can give; checks rejections read back from storage. */
export function isDraftRejectionReason(value: string): value is DraftRejectionReason {
  return Object.hasOwn(REJECTION_REASONS, value);
}

export type RejectedAssignment = ProposedAssignment & {
  readonly rejection: DraftRejectionReason;
  /** Set when `rejection` is "overlap": the volunteer's shifts it overlaps, by start then id. */
  readonly conflictingShiftIds?: readonly string[];
};

export type DraftValidation = {
  readonly accepted: readonly ProposedAssignment[];
  readonly rejected: readonly RejectedAssignment[];
};

export type DraftValidationInput = {
  /** The event the draft is for. Proposals for shifts outside it are rejected as unknown. */
  readonly eventId: string;
  /** Every shift in every event, so overlaps with the volunteer's other events are caught. */
  readonly shifts: readonly Shift[];
  readonly availability: readonly AvailabilityWindow[];
  /** Ids of the event's org's volunteers. Anyone else is rejected, so the draft can't reach outside the org. */
  readonly volunteerIds: readonly string[];
  readonly proposed: readonly ProposedAssignment[];
  /** ISO 8601 UTC. Shifts that have started by then are rejected, as in manual sign-up. */
  readonly now: string;
};

/** The shifts with `volunteerId` added to `shiftId`, as new values. */
function withAssignment(shifts: readonly Shift[], shiftId: string, volunteerId: string): Shift[] {
  return shifts.map((shift) =>
    shift.id === shiftId
      ? { ...shift, assignedVolunteerIds: [...shift.assignedVolunteerIds, volunteerId] }
      : shift,
  );
}

/** Why one proposal is rejected, given the shifts as they stand after earlier accepted proposals. */
function rejectionFor(
  input: DraftValidationInput,
  shifts: readonly Shift[],
  proposal: ProposedAssignment,
): Omit<RejectedAssignment, keyof ProposedAssignment> | null {
  const target = shifts.find((shift) => shift.id === proposal.shiftId);
  // A shift of another event counts as unknown, so a draft only ever touches its own event.
  if (!target || target.eventId !== input.eventId) return { rejection: "unknown-shift" };

  const signup = checkSignup(shifts, proposal.volunteerId, proposal.shiftId, input.now);
  if (!signup.allowed && signup.reason !== "overlap") return { rejection: signup.reason };
  if (!input.volunteerIds.includes(proposal.volunteerId)) return { rejection: "not-volunteer" };
  if (!signup.allowed) {
    return { rejection: "overlap", conflictingShiftIds: signup.conflictingShiftIds };
  }
  if (!isAvailable(input.availability, proposal.volunteerId, target)) {
    return { rejection: "not-available" };
  }
  return null;
}

/**
 * Checks each proposed assignment, in order, against the manual signup rules and the
 * volunteer's availability. Accepted proposals count toward later ones (staffing and overlaps).
 * A draft only ever adds people: nobody already on a shift is moved or removed.
 */
export function validateDraft(input: DraftValidationInput): DraftValidation {
  let shifts: readonly Shift[] = input.shifts;
  const accepted: ProposedAssignment[] = [];
  const rejected: RejectedAssignment[] = [];
  for (const proposal of input.proposed) {
    const rejection = rejectionFor(input, shifts, proposal);
    if (rejection) {
      rejected.push({ ...proposal, ...rejection });
    } else {
      accepted.push(proposal);
      shifts = withAssignment(shifts, proposal.shiftId, proposal.volunteerId);
    }
  }
  return { accepted, rejected };
}
