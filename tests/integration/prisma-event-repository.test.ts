import { describe, expect, it } from "vitest";
import {
  createPrismaEventRepository,
  type EventRow,
  type EventRowSource,
} from "@/lib/repositories/prisma-event-repository";

function makeRow(id: string, overrides: Partial<EventRow> = {}): EventRow {
  return {
    id,
    orgId: "org-1",
    name: id,
    category: "OTHER",
    address: null,
    description: null,
    link: null,
    status: "DRAFT",
    ...overrides,
  };
}

const eventColumns = {
  id: true,
  orgId: true,
  name: true,
  category: true,
  address: true,
  description: true,
  link: true,
  status: true,
};

function fakeSource(rows: EventRow[]): EventRowSource & { calls: unknown[] } {
  const calls: unknown[] = [];
  return {
    calls,
    event: {
      async findMany(args) {
        calls.push(args);
        return rows;
      },
      async findUnique(args) {
        calls.push(args);
        return rows.find((row) => row.id === args.where.id) ?? null;
      },
      async create(args) {
        calls.push(args);
        return makeRow("created", { ...args.data });
      },
      async update(args) {
        calls.push(args);
        return makeRow(args.where.id, { ...args.data });
      },
      async updateMany(args) {
        calls.push(args);
        return { count: 1 };
      },
    },
  };
}

const input = {
  name: "Gala",
  category: "FUNDRAISING",
  address: "1 Main St",
  description: "Dinner and an auction.",
  link: "https://example.org/gala",
} as const;

describe("Prisma EventRepository", () => {
  it("lists one org's events by name, then id, selecting only the fields the app needs", async () => {
    const source = fakeSource([makeRow("e1", { address: "1 Main St" })]);

    const events = await createPrismaEventRepository(source).listByOrg("org-1");

    expect(events).toEqual([makeRow("e1", { address: "1 Main St" })]);
    expect(source.calls).toEqual([
      {
        where: { orgId: "org-1" },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: eventColumns,
      },
    ]);
  });

  it("gets an event by id, or null when there is none", async () => {
    const repo = createPrismaEventRepository(fakeSource([makeRow("e1")]));

    expect(await repo.get("e1")).toEqual(makeRow("e1"));
    expect(await repo.get("missing")).toBeNull();
  });

  it("creates an event in an org", async () => {
    const source = fakeSource([]);

    const created = await createPrismaEventRepository(source).create("org-1", input);

    expect(source.calls).toEqual([{ data: { orgId: "org-1", ...input }, select: eventColumns }]);
    expect(created).toEqual({ id: "created", orgId: "org-1", ...input, status: "DRAFT" });
  });

  it("updates name, category, address, description and link only", async () => {
    const source = fakeSource([]);

    await createPrismaEventRepository(source).update("e1", input);

    expect(source.calls).toEqual([{ where: { id: "e1" }, data: input, select: eventColumns }]);
  });

  it("publishes an event by setting its status", async () => {
    const source = fakeSource([]);

    await createPrismaEventRepository(source).publish("e1");

    expect(source.calls).toEqual([{ where: { id: "e1" }, data: { status: "PUBLISHED" } }]);
  });
});
