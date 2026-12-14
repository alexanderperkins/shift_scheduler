import Anthropic from "@anthropic-ai/sdk";
import { createClaudeDraftAgent } from "@/lib/ai/claude-draft-agent";
import type { DraftAgent } from "@/lib/ai/draft-agent";
import { ruleBasedDraftAgent } from "@/lib/ai/rule-based-draft-agent";

/**
 * The app's drafter: Claude when ANTHROPIC_API_KEY is set (server env only, never NEXT_PUBLIC_*),
 * otherwise the free, deterministic rule-based drafter so the demo works without a key.
 */
export function getDraftAgent(
  env: Readonly<Record<string, string | undefined>> = process.env,
): DraftAgent {
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) return ruleBasedDraftAgent;
  const client = new Anthropic({ apiKey });
  return createClaudeDraftAgent((params) => client.beta.messages.create(params));
}
