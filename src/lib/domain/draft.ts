import type { AvailabilityWindow } from "@/lib/domain/availability";
import type { Shift } from "@/lib/domain/shift";
import type { SignupBlockReason } from "@/lib/domain/signup";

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
export type DraftRejectionReason = SignupBlockReason | "not-volunteer" | "not-available";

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

/**
 * Checks each proposed assignment, in order, against the manual signup rules and the
 * volunteer's availability. Accepted proposals count toward later ones (staffing and overlaps).
 */
export function validateDraft(_input: DraftValidationInput): DraftValidation {
  throw new Error("not implemented");
}
