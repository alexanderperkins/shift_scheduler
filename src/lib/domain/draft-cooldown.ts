/** How long after a paid (Claude) draft of an event starts before the event can be drafted again. */
export const DRAFT_COOLDOWN_SECONDS = 60;

/**
 * Whole seconds until the event can be drafted again with the paid drafter, or 0 if it can now.
 * `lastStartedAt` is when the last paid draft started (whether or not it finished), so a demo
 * sign-in or a script can't spend API credit by drafting over and over.
 */
export function draftCooldownLeft(lastStartedAt: string | null, now: string): number {
  if (lastStartedAt === null) return 0;
  const elapsedMs = Math.max(0, Date.parse(now) - Date.parse(lastStartedAt));
  return Math.max(0, Math.ceil(DRAFT_COOLDOWN_SECONDS - elapsedMs / 1000));
}
