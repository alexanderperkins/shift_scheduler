import { describe, expect, it } from "vitest";
import { createInMemoryDraftCooldownRepository } from "@/lib/repositories/in-memory-draft-cooldown-repository";
import {
  createPrismaDraftCooldownRepository,
  type DraftCooldownRowSource,
} from "@/lib/repositories/prisma-draft-cooldown-repository";

const NOW = "2026-12-05T10:00:00.000Z";
const later = (s: number) => new Date(Date.parse(NOW) + s * 1000).toISOString();

describe("in-memory DraftCooldownRepository", () => {
  it("claims the first start, refuses another within a minute, and claims again after it", async () => {
    const repo = createInMemoryDraftCooldownRepository();

    expect(await repo.claim("evt-1", NOW)).toEqual({ claimed: true });
    expect(await repo.claim("evt-1", later(15))).toEqual({
      claimed: false,
      retryAfterSeconds: 45,
    });
    expect(await repo.claim("evt-1", later(60))).toEqual({ claimed: true });
    expect(await repo.claim("evt-1", later(61))).toEqual({
      claimed: false,
      retryAfterSeconds: 59,
    });
  });

  it("keeps each event's cooldown separate", async () => {
    const repo = createInMemoryDraftCooldownRepository();
    await repo.claim("evt-1", NOW);

    expect(await repo.claim("evt-2", NOW)).toEqual({ claimed: true });
  });

  it("lets only one of two claims at the same moment through", async () => {
    const repo = createInMemoryDraftCooldownRepository();

    const results = await Promise.all([repo.claim("evt-1", NOW), repo.claim("evt-1", NOW)]);

    expect(results.filter((r) => r.claimed)).toHaveLength(1);
  });
});

function fakeSource(claimedRows: { eventId: string }[], stored: Date | null) {
  const queries: { sql: string; values: unknown[] }[] = [];
  const source: DraftCooldownRowSource = {
    async $queryRaw(strings, ...values) {
      queries.push({ sql: strings.join("?"), values });
      return claimedRows;
    },
    draftCooldown: {
      async findUnique(args) {
        expect(args).toEqual({ where: { eventId: "evt-1" } });
        return stored ? { eventId: "evt-1", startedAt: stored } : null;
      },
    },
  };
  return { source, queries };
}

describe("Prisma DraftCooldownRepository", () => {
  it("claims with one parameterized upsert that only updates a start older than a minute", async () => {
    const { source, queries } = fakeSource([{ eventId: "evt-1" }], null);

    expect(await createPrismaDraftCooldownRepository(source).claim("evt-1", NOW)).toEqual({
      claimed: true,
    });
    expect(queries).toHaveLength(1);
    expect(queries[0].sql).toMatch(/INSERT INTO "DraftCooldown"/);
    expect(queries[0].sql).toMatch(/ON CONFLICT \("eventId"\) DO UPDATE/);
    expect(queries[0].sql).toMatch(/WHERE "DraftCooldown"\."startedAt" <= \?/);
    expect(queries[0].values).toEqual(["evt-1", new Date(NOW), new Date(Date.parse(NOW) - 60_000)]);
  });

  it("reports how long to wait when the upsert changed nothing", async () => {
    const { source } = fakeSource([], new Date(Date.parse(NOW) - 15_000));

    expect(await createPrismaDraftCooldownRepository(source).claim("evt-1", NOW)).toEqual({
      claimed: false,
      retryAfterSeconds: 45,
    });
  });
});
