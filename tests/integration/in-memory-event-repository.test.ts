import { describe, expect, it } from "vitest";
import type { OrgEvent } from "@/lib/domain/event";
import { createInMemoryEventRepository } from "@/lib/repositories/in-memory-event-repository";

function makeEvent(id: string, overrides: Partial<OrgEvent> = {}): OrgEvent {
  return { id, orgId: "org-1", name: id, category: "OTHER", address: null, ...overrides };
}

function repoWith(seed: OrgEvent[] = []) {
  let n = 0;
  return createInMemoryEventRepository(seed, { newId: () => `new-${++n}` });
}

describe("in-memory EventRepository", () => {
  it("lists one org's events ordered by name, then id", async () => {
    const repo = repoWith([
      makeEvent("e3", { name: "Park Cleanup" }),
      makeEvent("e2", { name: "Food Drive", orgId: "org-2" }),
      makeEvent("e1", { name: "Bake Sale" }),
    ]);

    expect((await repo.listByOrg("org-1")).map((e) => e.id)).toEqual(["e1", "e3"]);
  });

  it("gets an event by id, or null when there is none", async () => {
    const repo = repoWith([makeEvent("e1")]);

    expect(await repo.get("e1")).toEqual(makeEvent("e1"));
    expect(await repo.get("missing")).toBeNull();
  });

  it("creates an event in an org with a new id", async () => {
    const repo = repoWith();

    const created = await repo.create("org-1", {
      name: "Gala",
      category: "FUNDRAISING",
      address: null,
      description: "Dinner and an auction.",
      link: "https://example.org/gala",
    });

    expect(created).toEqual({
      id: "new-1",
      orgId: "org-1",
      name: "Gala",
      category: "FUNDRAISING",
      address: null,
      description: "Dinner and an auction.",
      link: "https://example.org/gala",
    });
    expect(await repo.listByOrg("org-1")).toEqual([created]);
  });

  it("updates name, category and address but never the org", async () => {
    const repo = repoWith([makeEvent("e1")]);

    const updated = await repo.update("e1", {
      name: "Renamed",
      category: "SPORTS",
      address: "1 Main St",
      description: null,
      link: null,
    });

    expect(updated).toEqual({
      id: "e1",
      orgId: "org-1",
      name: "Renamed",
      category: "SPORTS",
      address: "1 Main St",
      description: null,
      link: null,
    });
    expect(await repo.get("e1")).toEqual(updated);
  });

  it("rejects an update to an event that does not exist", async () => {
    await expect(
      repoWith().update("missing", {
        name: "x",
        category: "OTHER",
        address: null,
        description: null,
        link: null,
      }),
    ).rejects.toThrow("Event missing not found");
  });

  it("does not let callers alter stored events by mutating results or the seed", async () => {
    const seed = [makeEvent("e1")];
    const repo = repoWith(seed);

    seed.push(makeEvent("e2"));
    const [first] = await repo.listByOrg("org-1");
    (first as { name: string }).name = "hacked";

    expect((await repo.listByOrg("org-1")).map((e) => [e.id, e.name])).toEqual([["e1", "e1"]]);
  });
});

describe("in-memory EventRepository.listPublished (#21)", () => {
  const browseSeed = [
    makeEvent("fair", { name: "Spring Fair", category: "COMMUNITY", status: "PUBLISHED" }),
    makeEvent("gala", { name: "Winter Gala", category: "FUNDRAISING", status: "PUBLISHED" }),
    makeEvent("cleanup", { name: "Park Cleanup", category: "ENVIRONMENT", status: "PUBLISHED" }),
    makeEvent("plan", { name: "Fair Planning", category: "COMMUNITY", status: "DRAFT" }),
    // Fixtures from before #17 have no status: they are drafts, like the database default.
    makeEvent("legacy", { name: "Old Fair", category: "COMMUNITY" }),
    makeEvent("other", {
      name: "Other Org Fair",
      category: "COMMUNITY",
      status: "PUBLISHED",
      orgId: "org-2",
    }),
  ];
  const all = { orgIds: ["org-1"], categories: [], name: "" } as const;

  async function ids(filter: Parameters<ReturnType<typeof repoWith>["listPublished"]>[0]) {
    return (await repoWith(browseSeed).listPublished(filter)).map((e) => e.id);
  }

  it("lists only published events of the given orgs, by name then id, hiding drafts", async () => {
    expect(await ids(all)).toEqual(["cleanup", "fair", "gala"]);
  });

  it("lists published events across several orgs", async () => {
    expect(await ids({ ...all, orgIds: ["org-1", "org-2"] })).toEqual([
      "other",
      "cleanup",
      "fair",
      "gala",
    ]);
  });

  it("returns nothing when no orgs are given", async () => {
    expect(await ids({ ...all, orgIds: [] })).toEqual([]);
  });

  it("keeps only events in one of the chosen categories", async () => {
    expect(await ids({ ...all, categories: ["COMMUNITY"] })).toEqual(["fair"]);
    expect(await ids({ ...all, categories: ["COMMUNITY", "ENVIRONMENT"] })).toEqual([
      "cleanup",
      "fair",
    ]);
  });

  it("keeps only events whose name contains the text, ignoring case", async () => {
    expect(await ids({ ...all, name: "GALA" })).toEqual(["gala"]);
    expect(await ids({ ...all, name: "an" })).toEqual(["cleanup"]);
    expect(await ids({ ...all, name: "nothing like it" })).toEqual([]);
  });

  it("applies the category and name filters together", async () => {
    expect(await ids({ ...all, categories: ["COMMUNITY", "FUNDRAISING"], name: "fair" })).toEqual([
      "fair",
    ]);
    expect(await ids({ ...all, categories: ["ENVIRONMENT"], name: "gala" })).toEqual([]);
  });

  it("returns copies, so callers can't alter stored events", async () => {
    const repo = repoWith(browseSeed);
    const [first] = await repo.listPublished(all);
    (first as { name: string }).name = "hacked";

    expect((await repo.listPublished(all)).map((e) => e.name)).not.toContain("hacked");
  });
});
