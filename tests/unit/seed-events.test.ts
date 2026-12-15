import { describe, expect, it } from "vitest";
import { draftDemoEvents } from "@/lib/repositories/seed-draft-demo";
import { seedEvents } from "@/lib/repositories/seed-events";

describe("demo seed events (#21)", () => {
  const all = [...seedEvents, ...draftDemoEvents];

  it("gives every demo event a status", () => {
    expect(all.filter((event) => event.status === undefined).map((event) => event.id)).toEqual([]);
  });

  it("publishes most demo events, so Browse events has something to show", () => {
    const published = all.filter((event) => event.status === "PUBLISHED");

    expect(published.length).toBeGreaterThan(all.length / 2);
    expect(published.some((event) => seedEvents.includes(event))).toBe(true);
  });

  it("keeps at least one demo event as a draft, to show that drafts stay hidden", () => {
    expect(all.some((event) => event.status === "DRAFT")).toBe(true);
  });
});
