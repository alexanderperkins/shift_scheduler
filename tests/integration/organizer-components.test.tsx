import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Field } from "@/app/organizer/_components/field";
import { OpsShiftTable } from "@/app/organizer/_components/ops-shift-table";
import { StaffingStats } from "@/app/organizer/_components/staffing-stats";
import type { Shift } from "@/lib/domain/shift";
import { summarizeStaffing } from "@/lib/domain/staffing-summary";

const utc = { timeZone: "UTC", locale: "en-US" };

function makeShift(id: string, assigned: number, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "e1",
    start: "2026-12-19T14:00:00.000Z",
    end: "2026-12-19T17:00:00.000Z",
    minStaff: 2,
    maxStaff: 4,
    cancelled: false,
    assignedVolunteerIds: Array.from({ length: assigned }, (_, i) => `v${i}`),
    ...overrides,
  };
}

function rowHtml(html: string, id: string): string {
  const match = html.match(new RegExp(`<tr[^>]*data-shift-id="${id}"[^>]*>[\\s\\S]*?</tr>`));
  if (!match) throw new Error(`no row for shift ${id}`);
  return match[0];
}

describe("Field", () => {
  it("shows the error under the input and marks the field invalid", () => {
    const html = renderToStaticMarkup(
      <Field id="sh-min" label="Min staff" error="Min staff can't be negative.">
        {(props) => <input {...props} />}
      </Field>,
    );

    expect(html).toContain("Min staff can&#x27;t be negative.");
    expect(html).toMatch(/<input[^>]*aria-invalid="true"/);
    expect(html).toMatch(/<input[^>]*aria-describedby="sh-min-error"/);
    expect(html).toContain('id="sh-min-error"');
  });

  it("shows no error and marks the field valid when there is none", () => {
    const html = renderToStaticMarkup(
      <Field id="ev-addr" label="Address" optional>
        {(props) => <input {...props} />}
      </Field>,
    );

    expect(html).toContain("(optional)");
    expect(html).toMatch(/<input[^>]*aria-invalid="false"/);
    expect(html).not.toContain("ev-addr-error");
  });
});

describe("StaffingStats", () => {
  it("shows understaffed, open spots, covered and overstaffed counts", () => {
    const html = renderToStaticMarkup(
      <StaffingStats
        summary={summarizeStaffing([makeShift("a", 0), makeShift("b", 3), makeShift("c", 9)])}
      />,
    );

    expect(html).toMatch(/data-stat="understaffed"[^>]*>[\s\S]*?>1</);
    expect(html).toMatch(/data-stat="openSpots"[^>]*>[\s\S]*?>2</);
    expect(html).toMatch(/data-stat="covered"[^>]*>[\s\S]*?>1</);
    expect(html).toMatch(/data-stat="overstaffed"[^>]*>[\s\S]*?>1</);
  });
});

describe("OpsShiftTable", () => {
  const shifts = [
    makeShift("under", 1),
    makeShift("ok", 2),
    makeShift("gone", 0, { cancelled: true }),
  ];

  it("renders a row per shift with its day, time, staffing and status", () => {
    const html = renderToStaticMarkup(
      <OpsShiftTable eventId="e1" shifts={shifts} formatOptions={utc} />,
    );
    const row = rowHtml(html, "under").replace(/\s/g, " ");

    expect(row).toContain('data-status="understaffed"');
    expect(row).toContain("Sat, Dec 19");
    expect(row).toContain("2:00 PM – 5:00 PM");
    expect(row).toContain("1/2–4");
    expect(row).toContain(">Understaffed<");
  });

  it("links Edit to the shift form and posts Cancel with cancelled = true", () => {
    const row = rowHtml(
      renderToStaticMarkup(<OpsShiftTable eventId="e1" shifts={shifts} formatOptions={utc} />),
      "ok",
    );

    expect(row).toMatch(/href="\/organizer\/events\/e1\?shift=ok"/);
    expect(row).toContain('name="shiftId" value="ok"');
    expect(row).toContain('name="cancelled" value="true"');
    expect(row).toContain(">Cancel<");
  });

  it("offers Restore, not Edit or Cancel, for a cancelled shift", () => {
    const row = rowHtml(
      renderToStaticMarkup(<OpsShiftTable eventId="e1" shifts={shifts} formatOptions={utc} />),
      "gone",
    );

    expect(row).toContain('data-status="cancelled"');
    expect(row).toContain('name="cancelled" value="false"');
    expect(row).toContain(">Restore<");
    expect(row).not.toContain("?shift=gone");
  });

  it("highlights the shift being edited", () => {
    const html = renderToStaticMarkup(
      <OpsShiftTable eventId="e1" shifts={shifts} editingShiftId="ok" formatOptions={utc} />,
    );

    expect(rowHtml(html, "ok")).toContain('aria-current="true"');
    expect(rowHtml(html, "under")).not.toContain("aria-current");
  });

  it("shows an empty state when the event has no shifts", () => {
    const html = renderToStaticMarkup(<OpsShiftTable eventId="e1" shifts={[]} />);

    expect(html).toContain("No shifts yet.");
    expect(html).not.toContain("<table");
  });
});
