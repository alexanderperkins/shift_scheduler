import { describe, expect, it } from "vitest";
import type { NewDraftRun } from "@/lib/domain/draft-run";
import { createInMemoryDraftRunRepository } from "@/lib/repositories/in-memory-draft-run-repository";
import {
  createPrismaDraftRunRepository,
  type DraftRunRow,
  type DraftRunRowSource,
} from "@/lib/repositories/prisma-draft-run-repository";

function newRun(eventId: string, createdAt: string, model = "claude-opus-5-5"): NewDraftRun {
  return {
    eventId,
    createdById: "user-organizer",
    model,
    inputTokens: 1200,
    outputTokens: 300,
    accepted: [{ shiftId: "s1", volunteerId: "vol-a", reason: "Free all morning" }],
    rejected: [
      { shiftId: "s2", volunteerId: "vol-b", reason: "Likes tickets", rejection: "not-available" },
      {
        shiftId: "s3",
        volunteerId: "vol-c",
        reason: "Nearby",
        rejection: "overlap",
        conflictingShiftIds: ["s9"],
      },
    ],
    createdAt,
  };
}

describe("in-memory DraftRunRepository", () => {
  it("saves a run with a new id and returns the newest run of an event", async () => {
    let n = 0;
    const repo = createInMemoryDraftRunRepository({ newId: () => `run-${++n}` });
    await repo.create(newRun("evt-1", "2026-12-14T10:00:00.000Z"));
    const latest = await repo.create(newRun("evt-1", "2026-12-14T11:00:00.000Z", "rule-based"));
    await repo.create(newRun("evt-2", "2026-12-14T12:00:00.000Z"));

    expect(latest).toEqual({
      id: "run-2",
      ...newRun("evt-1", "2026-12-14T11:00:00.000Z", "rule-based"),
    });
    expect(await repo.latestForEvent("evt-1")).toEqual(latest);
    expect(await repo.latestForEvent("evt-none")).toBeNull();
  });

  it("returns copies, so callers can't change what is stored", async () => {
    const repo = createInMemoryDraftRunRepository({ newId: () => "run-1" });
    const saved = await repo.create(newRun("evt-1", "2026-12-14T10:00:00.000Z"));
    (saved.accepted as unknown[]).length = 0;

    expect((await repo.latestForEvent("evt-1"))?.accepted).toHaveLength(1);
  });
});

function rowFrom(run: NewDraftRun, id = "run-1"): DraftRunRow {
  return {
    id,
    eventId: run.eventId,
    createdById: run.createdById,
    model: run.model,
    inputTokens: run.inputTokens,
    outputTokens: run.outputTokens,
    accepted: run.accepted,
    rejected: run.rejected,
    createdAt: new Date(run.createdAt),
  };
}

function fakeSource(found: DraftRunRow | null, markedCount = 1) {
  const calls: { method: string; args: unknown }[] = [];
  const source: DraftRunRowSource = {
    draftRun: {
      async create(args) {
        calls.push({ method: "create", args });
        return { id: "run-1", ...args.data, createdAt: args.data.createdAt };
      },
      async findFirst(args) {
        calls.push({ method: "findFirst", args });
        return found;
      },
      async update(args) {
        calls.push({ method: "update", args });
        return {};
      },
      async updateMany(args) {
        calls.push({ method: "updateMany", args });
        return { count: markedCount };
      },
    },
  };
  return { source, calls };
}

describe("Prisma DraftRunRepository", () => {
  it("writes every field, with the timestamp as a Date", async () => {
    const run = newRun("evt-1", "2026-12-14T10:00:00.000Z");
    const { source, calls } = fakeSource(null);

    const saved = await createPrismaDraftRunRepository(source).create(run);

    expect(saved).toEqual({ id: "run-1", ...run, publishedAt: null });
    expect(calls[0]?.args).toMatchObject({
      data: { ...run, createdAt: new Date(run.createdAt) },
    });
  });

  it("reads the newest run of an event, newest first then id", async () => {
    const run = newRun("evt-1", "2026-12-14T10:00:00.000Z");
    const { source, calls } = fakeSource(rowFrom(run));

    expect(await createPrismaDraftRunRepository(source).latestForEvent("evt-1")).toEqual({
      id: "run-1",
      ...run,
      publishedAt: null,
    });
    expect(calls[0]?.args).toMatchObject({
      where: { eventId: "evt-1" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  });

  it("returns null when the event has no run", async () => {
    const { source } = fakeSource(null);

    expect(await createPrismaDraftRunRepository(source).latestForEvent("evt-1")).toBeNull();
  });

  it("drops stored JSON entries that are not well-formed assignments", async () => {
    const row = {
      ...rowFrom(newRun("evt-1", "2026-12-14T10:00:00.000Z")),
      accepted: [{ shiftId: "s1", volunteerId: "vol-a", reason: "ok" }, { shiftId: 3 }, "junk"],
      rejected: { not: "an array" },
    };
    const { source } = fakeSource(row);

    const run = await createPrismaDraftRunRepository(source).latestForEvent("evt-1");

    expect(run?.accepted).toEqual([{ shiftId: "s1", volunteerId: "vol-a", reason: "ok" }]);
    expect(run?.rejected).toEqual([]);
  });

  it("saves edited proposals and the publish time", async () => {
    const { source, calls } = fakeSource(null);
    const repo = createPrismaDraftRunRepository(source);

    await repo.saveAccepted("run-1", [{ shiftId: "s1", volunteerId: "vol-b", reason: "picked" }]);
    const marked = await repo.markPublished("run-1", "2026-12-14T12:00:00.000Z");

    expect(marked).toBe(true);
    expect(calls.map((c) => c.args)).toEqual([
      {
        where: { id: "run-1" },
        data: { accepted: [{ shiftId: "s1", volunteerId: "vol-b", reason: "picked" }] },
      },
      {
        where: { id: "run-1", publishedAt: null },
        data: { publishedAt: new Date("2026-12-14T12:00:00.000Z") },
      },
    ]);
  });

  it("reports a run that was already published", async () => {
    const { source } = fakeSource(null, 0);

    expect(
      await createPrismaDraftRunRepository(source).markPublished(
        "run-1",
        "2026-12-14T12:00:00.000Z",
      ),
    ).toBe(false);
  });

  it("reads the publish time back", async () => {
    const row = {
      ...rowFrom(newRun("evt-1", "2026-12-14T10:00:00.000Z")),
      publishedAt: new Date("2026-12-14T12:00:00.000Z"),
    };
    const { source } = fakeSource(row);

    expect(
      (await createPrismaDraftRunRepository(source).latestForEvent("evt-1"))?.publishedAt,
    ).toBe("2026-12-14T12:00:00.000Z");
  });

  it("drops stored rejections whose reason is not a known rejection reason", async () => {
    const kept = { shiftId: "s1", volunteerId: "vol-a", reason: "ok", rejection: "shift-full" };
    const row = {
      ...rowFrom(newRun("evt-1", "2026-12-14T10:00:00.000Z")),
      rejected: [kept, { shiftId: "s2", volunteerId: "vol-b", reason: "ok", rejection: "made-up" }],
    };
    const { source } = fakeSource(row);

    const run = await createPrismaDraftRunRepository(source).latestForEvent("evt-1");

    expect(run?.rejected).toEqual([kept]);
  });
});
