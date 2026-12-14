import { describe, expect, it } from "vitest";
import {
  createPrismaAvailabilityRepository,
  type AvailabilityRow,
  type AvailabilityRowSource,
  type AvailabilityTable,
} from "@/lib/repositories/prisma-availability-repository";

const at = (hhmm: string) => `2026-12-05T${hhmm}:00.000Z`;

function makeRow(id: string, userId = "vol-a", start = "09:00", end = "10:00"): AvailabilityRow {
  return { id, userId, start: new Date(at(start)), end: new Date(at(end)) };
}

const columns = { id: true, userId: true, start: true, end: true };
const order = [{ userId: "asc" }, { start: "asc" }, { id: "asc" }];

type Call = { readonly method: string; readonly args: unknown; readonly inTransaction: boolean };

function fakeSource(rows: AvailabilityRow[], deletedCount = 1) {
  const calls: Call[] = [];
  const table = (inTransaction: boolean): AvailabilityTable => ({
    availability: {
      async findMany(args) {
        calls.push({ method: "findMany", args, inTransaction });
        return rows;
      },
      async create(args) {
        calls.push({ method: "create", args, inTransaction });
        return { id: "created", ...args.data };
      },
      async deleteMany(args) {
        calls.push({ method: "deleteMany", args, inTransaction });
        return { count: deletedCount };
      },
    },
  });
  const source: AvailabilityRowSource = {
    ...table(false),
    async $transaction(fn) {
      return fn(table(true));
    },
  };
  return { source, calls };
}

describe("Prisma AvailabilityRepository", () => {
  it("lists one volunteer's windows by start, mapping userId to volunteerId and dates to ISO", async () => {
    const { source, calls } = fakeSource([makeRow("a1")]);

    const windows = await createPrismaAvailabilityRepository(source).listByVolunteer("vol-a");

    expect(windows).toEqual([
      { id: "a1", volunteerId: "vol-a", start: at("09:00"), end: at("10:00") },
    ]);
    expect(calls).toEqual([
      {
        method: "findMany",
        args: { where: { userId: "vol-a" }, orderBy: order, select: columns },
        inTransaction: false,
      },
    ]);
  });

  it("lists only the given volunteers' windows, ordered by volunteer, then start", async () => {
    const { source, calls } = fakeSource([makeRow("a1"), makeRow("b1", "vol-b")]);

    const windows = await createPrismaAvailabilityRepository(source).listByVolunteers([
      "vol-a",
      "vol-b",
    ]);

    expect(windows.map((w) => w.volunteerId)).toEqual(["vol-a", "vol-b"]);
    expect(calls[0]?.args).toEqual({
      where: { userId: { in: ["vol-a", "vol-b"] } },
      orderBy: order,
      select: columns,
    });
  });

  it("skips the query when no volunteers are given", async () => {
    const { source, calls } = fakeSource([makeRow("a1")]);

    expect(await createPrismaAvailabilityRepository(source).listByVolunteers([])).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("deletes the absorbed windows (only the volunteer's own) and creates the merged one in one transaction", async () => {
    const { source, calls } = fakeSource([]);

    const added = await createPrismaAvailabilityRepository(source).add(
      { volunteerId: "vol-a", start: at("09:00"), end: at("12:00") },
      ["a1", "a2"],
    );

    expect(added).toEqual({
      id: "created",
      volunteerId: "vol-a",
      start: at("09:00"),
      end: at("12:00"),
    });
    expect(calls).toEqual([
      {
        method: "deleteMany",
        args: { where: { userId: "vol-a", id: { in: ["a1", "a2"] } } },
        inTransaction: true,
      },
      {
        method: "create",
        args: {
          data: { userId: "vol-a", start: new Date(at("09:00")), end: new Date(at("12:00")) },
          select: columns,
        },
        inTransaction: true,
      },
    ]);
  });

  it("skips the delete when nothing is absorbed", async () => {
    const { source, calls } = fakeSource([]);

    await createPrismaAvailabilityRepository(source).add(
      { volunteerId: "vol-a", start: at("09:00"), end: at("10:00") },
      [],
    );

    expect(calls.map((c) => c.method)).toEqual(["create"]);
  });

  it("removes a window only where both the id and the volunteer match", async () => {
    const { source, calls } = fakeSource([]);

    expect(await createPrismaAvailabilityRepository(source).remove("vol-a", "a1")).toBe(true);
    expect(calls).toEqual([
      {
        method: "deleteMany",
        args: { where: { userId: "vol-a", id: "a1" } },
        inTransaction: false,
      },
    ]);
  });

  it("reports false when no row matched, such as another volunteer's window", async () => {
    const { source } = fakeSource([], 0);

    expect(await createPrismaAvailabilityRepository(source).remove("vol-a", "b1")).toBe(false);
  });
});
