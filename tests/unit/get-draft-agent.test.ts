import { describe, expect, it } from "vitest";
import { getDraftAgent } from "@/lib/ai/get-draft-agent";
import { ruleBasedDraftAgent } from "@/lib/ai/rule-based-draft-agent";

describe("getDraftAgent", () => {
  it("uses the rule-based drafter when no API key is set", () => {
    expect(getDraftAgent({})).toBe(ruleBasedDraftAgent);
    expect(getDraftAgent({ ANTHROPIC_API_KEY: "" })).toBe(ruleBasedDraftAgent);
  });

  it("uses Claude when an API key is set, without calling the API", () => {
    const agent = getDraftAgent({ ANTHROPIC_API_KEY: "test-key-not-real" });

    expect(agent).not.toBe(ruleBasedDraftAgent);
    expect(typeof agent.draft).toBe("function");
  });
});
