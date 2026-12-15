import type { AvailabilityWindow } from "@/lib/domain/availability";
import type { ProposedAssignment, RejectedAssignment } from "@/lib/domain/draft";
import type { AcceptCheck, RemovalNotice, ShiftInvitation } from "@/lib/domain/invitation";
import type { WithdrawCheck } from "@/lib/domain/withdraw";

export type SendInvitationsRequest = {
  readonly eventId: string;
  readonly proposed: readonly ProposedAssignment[];
  readonly invitedById: string;
  /** ISO 8601 UTC. */
  readonly now: string;
  /** The org's volunteers' windows, from listOrgAvailability. */
  readonly availability: readonly AvailabilityWindow[];
  /** The event's org's volunteer ids. */
  readonly volunteerIds: readonly string[];
  /**
   * Publish this draft run with the invitations: claim its publishedAt (only if it is still unset)
   * and set the event to PUBLISHED, in the same transaction. If the run was already published,
   * nothing is written and the result says so. Null for a manual invite.
   */
  readonly publish: { readonly draftRunId: string } | null;
};

export type SendInvitationsResult = {
  readonly sent: readonly ShiftInvitation[];
  readonly rejected: readonly RejectedAssignment[];
  /** True when `publish` named a run that was already published, so nothing was sent. */
  readonly alreadyPublished: boolean;
};

export type DeclineCheck =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: "not-found" | "not-pending" };

/**
 * Data-access boundary for invitations and removal notices (issue #17). Roles are checked by the
 * caller; each write re-runs its domain check inside one atomic step.
 */
export interface InvitationRepository {
  /** Every pending invitation, oldest first. They hold a spot on their shift. */
  listPending(): Promise<ShiftInvitation[]>;
  /** One volunteer's invitations, newest first. */
  listForVolunteer(volunteerId: string): Promise<ShiftInvitation[]>;
  /** One volunteer's removal notices, newest first. */
  listNotices(volunteerId: string): Promise<RemovalNotice[]>;
  /** Runs planInvitations on the current shifts and invitations and creates the accepted ones. */
  send(request: SendInvitationsRequest): Promise<SendInvitationsResult>;
  /** checkAccept, then the assignment and the answer, as one step. */
  accept(id: string, volunteerId: string, now: string): Promise<AcceptCheck>;
  decline(id: string, volunteerId: string, now: string): Promise<DeclineCheck>;
  /** checkWithdraw, then removes the assignment and leaves the volunteer a notice, as one step. */
  removeVolunteer(
    shiftId: string,
    volunteerId: string,
    removedById: string,
    now: string,
  ): Promise<WithdrawCheck>;
  markNoticesRead(volunteerId: string): Promise<void>;
}
