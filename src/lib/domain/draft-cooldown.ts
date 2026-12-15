import type { DraftRun } from "@/lib/domain/draft-run";

/** How long after a Claude draft the same event can be drafted again. */
export const DRAFT_COOLDOWN_SECONDS = 60;

/**
 * Whole seconds until the event can be drafted again, or 0 if it can now. Only Claude drafts cost
 * money, so a rule-based draft never makes anyone wait. This keeps a demo sign-in (or a script)
 * from spending API credit by drafting over and over.
 */
export function draftCooldownLeft(
  latest: Pick<DraftRun, "model" | "createdAt"> | null,
  now: string,
): number {
  if (!latest || latest.model === "rule-based") return 0;
  const elapsedMs = Math.max(0, Date.parse(now) - Date.parse(latest.createdAt));
  return Math.max(0, Math.ceil(DRAFT_COOLDOWN_SECONDS - elapsedMs / 1000));
}
