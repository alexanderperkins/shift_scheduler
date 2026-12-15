import { draftCooldownLeft } from "@/lib/domain/draft-cooldown";
import type { DraftCooldownRepository } from "@/lib/repositories/draft-cooldown-repository";

export function createInMemoryDraftCooldownRepository(): DraftCooldownRepository {
  const lastStarted = new Map<string, string>();
  return {
    // Synchronous check-and-set (no await in between), so two claims can't both succeed.
    async claim(eventId, now) {
      const retryAfterSeconds = draftCooldownLeft(lastStarted.get(eventId) ?? null, now);
      if (retryAfterSeconds > 0) return { claimed: false, retryAfterSeconds };
      lastStarted.set(eventId, now);
      return { claimed: true };
    },
  };
}
