import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ShiftsPage from "@/app/shifts/page";
import { ShiftTable } from "@/app/shifts/shift-table";
import { findConflicts } from "@/lib/domain/conflicts";
import type { Shift } from "@/lib/domain/shift";
import { shiftDisplayStatus } from "@/lib/domain/staffing-status";
import { seedShifts } from "@/lib/repositories/seed-shifts";

const utc = { timeZone: "UTC", locale: "en-US" };
const normalize = (s: string) => s.replace(/\s/g, " ");

function makeShift(id: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "spring-fair",
    start: "2026-12-01T14:00:00.000Z",
    end: "2026-12-01T16:00:00.000Z",
    minStaff: 2,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: ["v1", "v2"],
    ...overrides,
  };
}

function rowStatus(html: string, id: string): string | undefined {
  const match = html.match(new RegExp(`<tr[^>]*data-shift-id="${id}"[^>]*data-status="([a-z]+)"`));
  return match?.[1];
}

/** The markup of one table row, from its opening <tr> to the matching </tr>. */
function rowHtml(html: string, id: string): string {
  const match = html.match(new RegExp(`<tr[^>]*data-shift-id="${id}"[^>]*>[\\s\\S]*?</tr>`));
  if (!match) throw new Error(`no row for shift ${id}`);
  return match[0];
}

/** The shift IDs a row's double-booking warnings point at, in render order. */
function conflictTargets(html: string, id: string): string[] {
  return [...rowHtml(html, id).matchAll(/data-conflict-with="([^"]+)"/g)].map((m) => m[1]);
}

describe("ShiftTable", () => {
  const shifts = [
    makeShift("under", { assignedVolunteerIds: ["v1"] }),
    makeShift("covered"),
    makeShift("over", { assignedVolunteerIds: ["v1", "v2", "v3", "v4"] }),
    makeShift("gone", { cancelled: true, assignedVolunteerIds: [] }),
  ];

  it("renders one row per shift tagged with its display status", () => {
    const html = renderToStaticMarkup(<ShiftTable shifts={shifts} formatOptions={utc} />);

    expect(rowStatus(html, "under")).toBe("understaffed");
    expect(rowStatus(html, "covered")).toBe("covered");
    expect(rowStatus(html, "over")).toBe("overstaffed");
    expect(rowStatus(html, "gone")).toBe("cancelled");
  });

  it("shows a human-readable status label for each shift, including Cancelled", () => {
    const html = renderToStaticMarkup(<ShiftTable shifts={shifts} formatOptions={utc} />);

    for (const label of ["Understaffed", "Covered", "Overstaffed", "Cancelled"]) {
      expect(html).toContain(`>${label}<`);
    }
  });

  it("shows the event, assigned count, staffing range, and formatted time", () => {
    const html = normalize(
      renderToStaticMarkup(<ShiftTable shifts={[makeShift("s1")]} formatOptions={utc} />),
    );

    expect(html).toContain("spring-fair");
    expect(html).toContain("Dec 1, 2026, 2:00 PM – 4:00 PM");
    expect(html).toContain(">2<");
    expect(html).toContain(">2–3<");
  });

  describe("double-booking warnings", () => {
    // v1 works 14:00–16:00 in "a" and 15:00–17:00 in "b"; "c" (16:00–18:00) is back-to-back with "a".
    const overlapping = [
      makeShift("a", { assignedVolunteerIds: ["v1", "v2"] }),
      makeShift("b", {
        start: "2026-12-01T15:00:00.000Z",
        end: "2026-12-01T17:00:00.000Z",
        assignedVolunteerIds: ["v1", "v3"],
      }),
      makeShift("c", {
        start: "2026-12-01T16:00:00.000Z",
        end: "2026-12-01T18:00:00.000Z",
        assignedVolunteerIds: ["v2", "v4"],
      }),
    ];
    const conflicts = findConflicts(overlapping);

    it("shows a warning badge on both conflicting shifts naming the other shift and the volunteer", () => {
      const html = renderToStaticMarkup(
        <ShiftTable shifts={overlapping} conflicts={conflicts} formatOptions={utc} />,
      );

      expect(conflictTargets(html, "a")).toEqual(["b"]);
      expect(conflictTargets(html, "b")).toEqual(["a"]);
      expect(rowHtml(html, "a")).toContain("Double-booked with b (v1)");
      expect(rowHtml(html, "b")).toContain("Double-booked with a (v1)");
    });

    it("shows no warning on a shift without conflicts", () => {
      const html = renderToStaticMarkup(
        <ShiftTable shifts={overlapping} conflicts={conflicts} formatOptions={utc} />,
      );

      expect(conflictTargets(html, "c")).toEqual([]);
      expect(rowHtml(html, "c")).not.toContain("Double-booked");
    });

    it("shows one warning per conflict when a shift conflicts with several shifts", () => {
      const triple = [
        makeShift("x", { assignedVolunteerIds: ["v1", "v2"] }),
        makeShift("y", { assignedVolunteerIds: ["v1"] }),
        makeShift("z", { assignedVolunteerIds: ["v2"] }),
      ];
      const html = renderToStaticMarkup(
        <ShiftTable shifts={triple} conflicts={findConflicts(triple)} formatOptions={utc} />,
      );

      expect(conflictTargets(html, "x")).toEqual(["y", "z"]);
      expect(rowHtml(html, "x")).toContain("Double-booked with y (v1)");
      expect(rowHtml(html, "x")).toContain("Double-booked with z (v2)");
    });

    it("shows no warnings when no conflicts are passed", () => {
      const html = renderToStaticMarkup(<ShiftTable shifts={overlapping} formatOptions={utc} />);

      expect(html).not.toContain("data-conflict-with");
    });
  });

  it("shows an empty-state message when there are no shifts", () => {
    const html = renderToStaticMarkup(<ShiftTable shifts={[]} formatOptions={utc} />);

    expect(html).toContain("No shifts yet.");
    expect(html).not.toContain("<table");
  });
});

describe("/shifts page", () => {
  it("lists every seeded shift with its display status", async () => {
    const html = renderToStaticMarkup(await ShiftsPage());

    expect(seedShifts.length).toBeGreaterThan(0);
    for (const shift of seedShifts) {
      expect(rowStatus(html, shift.id)).toBe(shiftDisplayStatus(shift));
    }
  });

  it("warns on both shifts of every double-booking found in the seed data", async () => {
    const conflicts = findConflicts(seedShifts);
    const html = renderToStaticMarkup(await ShiftsPage());

    expect(conflicts.length).toBeGreaterThan(0);
    for (const {
      shiftIds: [first, second],
    } of conflicts) {
      expect(conflictTargets(html, first)).toContain(second);
      expect(conflictTargets(html, second)).toContain(first);
    }
  });

  it("seeds at least one shift in each display status", () => {
    const statuses = new Set(seedShifts.map(shiftDisplayStatus));

    expect(statuses).toEqual(new Set(["understaffed", "covered", "overstaffed", "cancelled"]));
  });
});
