import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OccupiedBlocks } from "@/app/availability/_components/occupied-blocks";

// A UTC day, so minutes from the day's start are easy to read.
const DAY_START = Date.parse("2026-12-20T00:00:00.000Z");
const DAY_END = Date.parse("2026-12-21T00:00:00.000Z");

const shifts = [
  {
    id: "s1",
    eventName: "Spring Fair",
    start: "2026-12-20T09:00:00.000Z",
    end: "2026-12-20T11:30:00.000Z",
  },
  {
    id: "next-day",
    eventName: "Food Drive",
    start: "2026-12-21T09:00:00.000Z",
    end: "2026-12-21T11:00:00.000Z",
  },
];

function render(): string {
  return renderToStaticMarkup(
    <OccupiedBlocks shifts={shifts} dayStartMs={DAY_START} dayEndMs={DAY_END} pxPerMinute={1} />,
  );
}

describe("OccupiedBlocks", () => {
  it("draws an Occupied block with the shift's event and times for each shift on that day", () => {
    const html = render();

    const block = html.match(/<div[^>]*data-occupied-shift="s1"[^>]*>[\s\S]*?<\/div>/)?.[0];
    expect(block).toBeDefined();
    expect(block).toContain("Occupied");
    expect(block).toContain("Spring Fair");
    expect(block).toContain("09:00");
    expect(block).toContain("11:30");
    expect(block).toMatch(/top:\s*540px/);
    expect(block).toMatch(/height:\s*150px/);
  });

  it("leaves out shifts on other days and offers no remove button", () => {
    const html = render();

    expect(html).not.toContain('data-occupied-shift="next-day"');
    expect(html).not.toContain("<button");
  });
});
