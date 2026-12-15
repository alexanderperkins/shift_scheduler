import type { OrgEvent } from "@/lib/domain/event";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { InMemoryOptions } from "@/lib/repositories/in-memory-shift-repository";

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function byNameThenId(a: OrgEvent, b: OrgEvent): number {
  return compareStrings(a.name, b.name) || compareStrings(a.id, b.id);
}

export function createInMemoryEventRepository(
  seed: readonly OrgEvent[],
  { newId = () => crypto.randomUUID() }: InMemoryOptions = {},
): EventRepository {
  const events = new Map(seed.map((event) => [event.id, { ...event }]));

  return {
    async listByOrg(orgId) {
      return [...events.values()]
        .filter((event) => event.orgId === orgId)
        .map((event) => ({ ...event }))
        .sort(byNameThenId);
    },
    async listPublished({ orgIds, categories, name }) {
      const needle = name.toLowerCase();
      return [...events.values()]
        .filter(
          (event) =>
            event.status === "PUBLISHED" &&
            orgIds.includes(event.orgId) &&
            (categories.length === 0 || categories.includes(event.category)) &&
            event.name.toLowerCase().includes(needle),
        )
        .map((event) => ({ ...event }))
        .sort(byNameThenId);
    },
    async get(id) {
      const event = events.get(id);
      return event ? { ...event } : null;
    },
    async create(orgId, input) {
      const event: OrgEvent = { id: newId(), orgId, ...input };
      events.set(event.id, event);
      return { ...event };
    },
    async update(id, input) {
      const current = events.get(id);
      if (!current) throw new Error(`Event ${id} not found`);
      const next: OrgEvent = { ...current, ...input };
      events.set(id, next);
      return { ...next };
    },
    async publish(id) {
      const current = events.get(id);
      if (!current) throw new Error(`Event ${id} not found`);
      events.set(id, { ...current, status: "PUBLISHED" });
    },
  };
}
