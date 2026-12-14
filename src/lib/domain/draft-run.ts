import type { ProposedAssignment, RejectedAssignment } from "@/lib/domain/draft";

/** One saved schedule draft for an event (issue #16): the audit log of a run. Never shown to volunteers. */
export type DraftRun = {
  readonly id: string;
  readonly eventId: string;
  readonly createdById: string;
  /** The Claude model id, or "rule-based" for the drafter used without an API key. */
  readonly model: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly accepted: readonly ProposedAssignment[];
  readonly rejected: readonly RejectedAssignment[];
  /** ISO 8601 UTC. */
  readonly createdAt: string;
};

export type NewDraftRun = Omit<DraftRun, "id">;
