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
  };
}
