import type { DraftRun } from "@/lib/domain/draft-run";
import type { DraftRunRepository } from "@/lib/repositories/draft-run-repository";
import type { InMemoryOptions } from "@/lib/repositories/in-memory-shift-repository";

function copy(run: DraftRun): DraftRun {
  return structuredClone(run);
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function createInMemoryDraftRunRepository({
  newId = () => crypto.randomUUID(),
}: InMemoryOptions = {}): DraftRunRepository {
  const runs: DraftRun[] = [];
  function change(id: string, patch: Partial<DraftRun>) {
    const i = runs.findIndex((run) => run.id === id);
    if (i < 0) throw new Error(`Draft run ${id} not found`);
    runs[i] = { ...runs[i], ...structuredClone(patch) };
  }
  return {
    async create(run) {
      const saved: DraftRun = { id: newId(), ...structuredClone(run) };
      runs.push(saved);
      return copy(saved);
    },
    async latestForEvent(eventId) {
      const newest = runs
        .filter((run) => run.eventId === eventId)
        .sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || compareStrings(b.id, a.id),
        )[0];
      return newest ? copy(newest) : null;
    },
    async saveAccepted(id, accepted) {
      change(id, { accepted });
    },
    async markPublished(id, at) {
      const run = runs.find((r) => r.id === id);
      if (!run || run.publishedAt) return false;
      change(id, { publishedAt: at });
      return true;
    },
  };
}
