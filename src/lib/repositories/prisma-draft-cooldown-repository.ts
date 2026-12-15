import { DRAFT_COOLDOWN_SECONDS, draftCooldownLeft } from "@/lib/domain/draft-cooldown";
import type { DraftCooldownRepository } from "@/lib/repositories/draft-cooldown-repository";

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface DraftCooldownRowSource {
  /** Tagged-template raw query: values are sent as parameters, never spliced into the SQL. */
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
  draftCooldown: {
    findUnique(args: {
      where: { eventId: string };
    }): Promise<{ eventId: string; startedAt: Date } | null>;
  };
}

export function createPrismaDraftCooldownRepository(
  db: DraftCooldownRowSource,
): DraftCooldownRepository {
  return {
    async claim(eventId, now) {
      const at = new Date(now);
      const cutoff = new Date(at.getTime() - DRAFT_COOLDOWN_SECONDS * 1000);
      // One statement: insert, or move the start forward only if the last one is old enough.
      // Postgres locks the row, so a second claim at the same moment re-checks and changes nothing.
      const rows = await db.$queryRaw`
        INSERT INTO "DraftCooldown" ("eventId", "startedAt") VALUES (${eventId}, ${at})
        ON CONFLICT ("eventId") DO UPDATE SET "startedAt" = EXCLUDED."startedAt"
        WHERE "DraftCooldown"."startedAt" <= ${cutoff}
        RETURNING "eventId"`;
      if (Array.isArray(rows) && rows.length > 0) return { claimed: true };
      const row = await db.draftCooldown.findUnique({ where: { eventId } });
      const left = draftCooldownLeft(row ? row.startedAt.toISOString() : null, now);
      // A row we couldn't move but that is already old enough can only mean a claim at this moment.
      return { claimed: false, retryAfterSeconds: Math.max(left, 1) };
    },
  };
}
