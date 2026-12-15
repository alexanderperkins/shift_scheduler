import type { DraftAgent } from "@/lib/ai/draft-agent";
import { planRuleBasedDraft } from "@/lib/domain/rule-based-draft";

/** The drafter used without ANTHROPIC_API_KEY: deterministic, free, and needs no network. */
export const ruleBasedDraftAgent: DraftAgent = {
  usesApi: false,
  async draft(input) {
    return {
      proposed: planRuleBasedDraft(input),
      model: "rule-based",
      inputTokens: 0,
      outputTokens: 0,
    };
  },
};
