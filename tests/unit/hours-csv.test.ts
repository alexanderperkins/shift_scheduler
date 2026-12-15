import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import { csvField, hoursCsv, type HoursCsvShift } from "@/lib/domain/hours-csv";

const VOL = "vol-ana";
const HEADER =
  "Event,Shift start (UTC),Shift end (UTC),Check-in (UTC),Check-out (UTC),Minutes counted";

function at(time: string): string {
  return `2026-12-05T${time}:00.000Z`;
}

function makeShift(
  id: string,
  start: string,
  end: string,
  overrides: Partial<HoursCsvShift> = {},
): HoursCsvShift {
  return {
    id,
    start: at(start),
    end: at(end),
    cancelled: false,
    eventName: "Spring Fair",
    ...overrides,
  };
}

function makeRecord(
  id: string,
  shiftId: string,
  checkIn: string,
  checkOut: string | null,
  overrides: Partial<AttendanceRecord> = {},
): AttendanceRecord {
  return {
    id,
    volunteerId: VOL,
    shiftId,
    checkIn: at(checkIn),
    checkOut: checkOut === null ? null : at(checkOut),
    confirmed: true,
    ...overrides,
  };
}

function lines(csv: string): string[] {
  return csv.split("\r\n");
}

describe("csvField", () => {
  it("leaves a plain value as it is", () => {
    expect(csvField("Spring Fair")).toBe("Spring Fair");
  });

  it.each([
    ["a comma", "Fair, day 1", '"Fair, day 1"'],
    ["a double quote", 'The "big" fair', '"The ""big"" fair"'],
    ["a line feed", "Fair\nday", '"Fair\nday"'],
    ["a carriage return inside", "Fair\rday", '"Fair\rday"'],
  ])("quotes a value with %s", (_label, value, expected) => {
    expect(csvField(value)).toBe(expected);
  });

  it.each([
    ["=", '=HYPERLINK("http://x")', '"\'=HYPERLINK(""http://x"")"'],
    ["+", "+1+1", "'+1+1"],
    ["-", "-2+3", "'-2+3"],
    ["@", "@SUM(A1)", "'@SUM(A1)"],
    ["a tab", "\tcmd", "'\tcmd"],
    ["a carriage return", "\rcmd", '"\'\rcmd"'],
  ])("defuses a formula starting with %s", (_label, value, expected) => {
    expect(csvField(value)).toBe(expected);
  });

  it("keeps an empty value empty", () => {
    expect(csvField("")).toBe("");
  });
});

describe("hoursCsv", () => {
  it("has only the header and a zero total when there are no records", () => {
    expect(lines(hoursCsv(VOL, [], []))).toEqual([HEADER, "Total,,,,,0", ""]);
  });

  it("lists a confirmed record with its clamped minutes and the total", () => {
    const shifts = [makeShift("s1", "13:00", "15:00")];
    const records = [makeRecord("r1", "s1", "12:50", "15:10")];
    expect(lines(hoursCsv(VOL, records, shifts))).toEqual([
      HEADER,
      `Spring Fair,${at("13:00")},${at("15:00")},${at("12:50")},${at("15:10")},120`,
      "Total,,,,,120",
      "",
    ]);
  });

  it("leaves out unconfirmed records, records with no check-out, and cancelled or unknown shifts", () => {
    const shifts = [
      makeShift("s1", "13:00", "15:00"),
      makeShift("s2", "16:00", "17:00", { cancelled: true }),
    ];
    const records = [
      makeRecord("pending", "s1", "13:00", "14:00", { confirmed: false }),
      makeRecord("open", "s1", "13:00", null, { confirmed: true }),
      makeRecord("cancelled", "s2", "16:00", "17:00"),
      makeRecord("unknown", "s9", "16:00", "17:00"),
    ];
    expect(lines(hoursCsv(VOL, records, shifts))).toEqual([HEADER, "Total,,,,,0", ""]);
  });

  it("never includes another volunteer's records", () => {
    const shifts = [makeShift("s1", "13:00", "15:00", { eventName: "Fair" })];
    const records = [
      makeRecord("mine", "s1", "13:00", "14:00"),
      makeRecord("theirs", "s1", "13:00", "15:00", { volunteerId: "vol-ben" }),
    ];
    const csv = hoursCsv(VOL, records, shifts);
    expect(lines(csv)).toEqual([
      HEADER,
      `Fair,${at("13:00")},${at("15:00")},${at("13:00")},${at("14:00")},60`,
      "Total,,,,,60",
      "",
    ]);
  });

  it("sorts rows by check-in and counts overlapping time once in the total", () => {
    const shifts = [makeShift("s1", "13:00", "15:00"), makeShift("s2", "14:00", "16:00")];
    const records = [
      makeRecord("r2", "s2", "14:00", "16:00"),
      makeRecord("r1", "s1", "13:00", "15:00"),
    ];
    const out = lines(hoursCsv(VOL, records, shifts));
    expect(out[1]).toMatch(/,120$/);
    expect(out[1]).toContain(`,${at("13:00")},${at("15:00")},`);
    expect(out[2]).toContain(`,${at("14:00")},${at("16:00")},`);
    expect(out[3]).toBe("Total,,,,,180");
  });

  it("escapes event names, including formulas", () => {
    const shifts = [makeShift("s1", "13:00", "15:00", { eventName: '=cmd|"/c calc"!A1' })];
    const records = [makeRecord("r1", "s1", "13:00", "14:00")];
    expect(lines(hoursCsv(VOL, records, shifts))[1]).toBe(
      `"'=cmd|""/c calc""!A1",${at("13:00")},${at("15:00")},${at("13:00")},${at("14:00")},60`,
    );
  });
});
