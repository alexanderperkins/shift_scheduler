import type { ProposedAssignment } from "@/lib/domain/draft";
import type { RuleBasedDraftInput } from "@/lib/domain/rule-based-draft";

/** A volunteer as the drafter sees them: id and display name only. */
export type DraftVolunteer = { readonly id: string; readonly name: string };

/**
 * What a drafter gets: one event's org data, already scoped on the server to that org's volunteers.
 * `shifts` holds every shift (all events) so overlaps can be checked, but drafters only propose for
 * `eventId`, and the Claude drafter only shows the model other events' shifts as busy times.
 */
export type DraftAgentInput = RuleBasedDraftInput & {
  readonly eventName: string;
  readonly volunteers: readonly DraftVolunteer[];
};

export type DraftAgentResult = {
  readonly proposed: readonly ProposedAssignment[];
  /** The Claude model id, or "rule-based". */
  readonly model: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
};

/** Proposes assignments. Its output is untrusted: the caller always runs validateDraft on it. */
export interface DraftAgent {
  /** True when each draft calls the paid Claude API; the service then applies the cooldown. */
  readonly usesApi: boolean;
  draft(input: DraftAgentInput): Promise<DraftAgentResult>;
}

/** Thrown when a drafter can't produce a draft (refusal, too many turns, API failure). */
export class DraftAgentError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "DraftAgentError";
  }
}
