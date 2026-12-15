import { describe, expect, it } from "vitest";
import { DRAFT_COOLDOWN_SECONDS, draftCooldownLeft } from "@/lib/domain/draft-cooldown";

const NOW = "2026-12-05T10:00:00.000Z";
const secondsBefore = (s: number) => new Date(Date.parse(NOW) - s * 1000).toISOString();
const run = (model: string, createdAt: string) => ({ model, createdAt });

describe("draftCooldownLeft", () => {
  it("lets the first draft of an event run", () => {
    expect(draftCooldownLeft(null, NOW)).toBe(0);
  });

  it("waits a minute after a Claude draft, counting down in whole seconds", () => {
    expect(DRAFT_COOLDOWN_SECONDS).toBe(60);
    expect(draftCooldownLeft(run("claude-opus-5-5", secondsBefore(10)), NOW)).toBe(50);
    expect(draftCooldownLeft(run("claude-opus-5-5", secondsBefore(59.2)), NOW)).toBe(1);
  });

  it("lets a draft run again exactly when the minute is up, and after", () => {
    expect(draftCooldownLeft(run("claude-opus-5-5", secondsBefore(60)), NOW)).toBe(0);
    expect(draftCooldownLeft(run("claude-opus-5-5", secondsBefore(3600)), NOW)).toBe(0);
  });

  it("never waits after a rule-based draft, which costs nothing", () => {
    expect(draftCooldownLeft(run("rule-based", secondsBefore(1)), NOW)).toBe(0);
  });

  it("waits the full minute when the last draft's time is ahead of the clock", () => {
    expect(draftCooldownLeft(run("claude-opus-5-5", "2026-12-05T10:05:00.000Z"), NOW)).toBe(60);
  });
});
