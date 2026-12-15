import type { Prisma } from "@/generated/prisma/client";
import {
  isDraftRejectionReason,
  type ProposedAssignment,
  type RejectedAssignment,
} from "@/lib/domain/draft";
import type { DraftRun } from "@/lib/domain/draft-run";
import type { DraftRunRepository } from "@/lib/repositories/draft-run-repository";

/** The columns this repository reads from the `DraftRun` table. JSON columns arrive as `unknown`. */
export type DraftRunRow = {
  id: string;
  eventId: string;
  createdById: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  accepted: unknown;
  rejected: unknown;
  createdAt: Date;
  publishedAt?: Date | null;
};

const select = {
  id: true,
  eventId: true,
  createdById: true,
  model: true,
  inputTokens: true,
  outputTokens: true,
  accepted: true,
  rejected: true,
  createdAt: true,
  publishedAt: true,
} satisfies Prisma.DraftRunSelect;

const newestFirst = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.DraftRunOrderByWithRelationInput[];

type DraftRunData = Omit<DraftRunRow, "id" | "accepted" | "rejected" | "publishedAt"> & {
  accepted: Prisma.InputJsonValue;
  rejected: Prisma.InputJsonValue;
};

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface DraftRunRowSource {
  draftRun: {
    create(args: { data: DraftRunData; select: typeof select }): Promise<DraftRunRow>;
    findFirst(args: {
      where: { eventId: string };
      orderBy: typeof newestFirst;
      select: typeof select;
    }): Promise<DraftRunRow | null>;
    update(args: {
      where: { id: string };
      data: { accepted: Prisma.InputJsonValue };
    }): Promise<unknown>;
    updateMany(args: {
      where: { id: string; publishedAt: null };
      data: { publishedAt: Date };
    }): Promise<{ count: number }>;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toProposed(value: unknown): ProposedAssignment | null {
  if (!isRecord(value)) return null;
  const { shiftId, volunteerId, reason } = value;
  if (typeof shiftId !== "string" || typeof volunteerId !== "string") return null;
  if (typeof reason !== "string") return null;
  return { shiftId, volunteerId, reason };
}

function toRejected(value: unknown): RejectedAssignment | null {
  const proposed = toProposed(value);
  if (!proposed || !isRecord(value)) return null;
  const { rejection } = value;
  if (typeof rejection !== "string" || !isDraftRejectionReason(rejection)) return null;
  const ids = value.conflictingShiftIds;
  return {
    ...proposed,
    rejection,
    ...(Array.isArray(ids) && { conflictingShiftIds: ids.filter((id) => typeof id === "string") }),
  };
}

/** Reads a JSON column written by this repository; malformed entries are dropped, never trusted. */
function parseList<T>(json: unknown, parse: (value: unknown) => T | null): T[] {
  if (!Array.isArray(json)) return [];
  return json.map(parse).filter((item): item is T => item !== null);
}

function toDraftRun(row: DraftRunRow): DraftRun {
  return {
    id: row.id,
    eventId: row.eventId,
    createdById: row.createdById,
    model: row.model,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    accepted: parseList(row.accepted, toProposed),
    rejected: parseList(row.rejected, toRejected),
    createdAt: row.createdAt.toISOString(),
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
  };
}

export function createPrismaDraftRunRepository(db: DraftRunRowSource): DraftRunRepository {
  return {
    async create(run) {
      const row = await db.draftRun.create({
        data: {
          ...run,
          accepted: run.accepted as Prisma.InputJsonValue,
          rejected: run.rejected as Prisma.InputJsonValue,
          createdAt: new Date(run.createdAt),
        },
        select,
      });
      return toDraftRun(row);
    },
    async latestForEvent(eventId) {
      const row = await db.draftRun.findFirst({
        where: { eventId },
        orderBy: newestFirst,
        select,
      });
      return row ? toDraftRun(row) : null;
    },
    async saveAccepted(id, accepted) {
      await db.draftRun.update({
        where: { id },
        data: { accepted: accepted as Prisma.InputJsonValue },
      });
    },
    async markPublished(id, at) {
      const { count } = await db.draftRun.updateMany({
        where: { id, publishedAt: null },
        data: { publishedAt: new Date(at) },
      });
      return count > 0;
    },
  };
}
