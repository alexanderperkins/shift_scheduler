import type { DraftRun, NewDraftRun } from "@/lib/domain/draft-run";

/** Data-access boundary for schedule drafts (issue #16). Roles are checked by the caller. */
export interface DraftRunRepository {
  create(run: NewDraftRun): Promise<DraftRun>;
  /** The event's newest run (by createdAt, then id), or null when it has none. */
  latestForEvent(eventId: string): Promise<DraftRun | null>;
}
