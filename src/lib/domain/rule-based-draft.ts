import type { DraftValidationInput, ProposedAssignment } from "@/lib/domain/draft";

/** The rule-based drafter's input: everything validateDraft needs except the proposals. */
export type RuleBasedDraftInput = Omit<DraftValidationInput, "proposed">;

/** A deterministic draft, used when no Anthropic API key is set. */
export function planRuleBasedDraft(_input: RuleBasedDraftInput): ProposedAssignment[] {
  throw new Error("not implemented");
}
