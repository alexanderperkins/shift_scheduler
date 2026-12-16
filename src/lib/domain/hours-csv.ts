import type { AttendanceRecord } from "@/lib/domain/attendance";
import { confirmedServiceMinutes } from "@/lib/domain/service-hours";
import type { Shift } from "@/lib/domain/shift";

/** A shift as the hours export needs it: its window, whether it was cancelled, and its event's name. */
export type HoursCsvShift = Pick<Shift, "id" | "start" | "end" | "cancelled"> & {
  readonly eventName: string;
};

const HEADER =
  "Event,Shift start (UTC),Shift end (UTC),Check-in (UTC),Check-out (UTC),Minutes counted";
const FORMULA_START = /^[=+\-@\t\r]/;
const CRLF = "\r\n";
const NEEDS_QUOTES = /[",\r\n]/;

/**
 * Escapes one CSV field (RFC 4180), and defuses spreadsheet formulas: a field starting with
 * =, +, -, @, a tab or a carriage return gets a leading apostrophe, so Excel or Sheets shows it as text.
 */
export function csvField(value: string): string {
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * The CSV of one volunteer's confirmed service hours: one row per confirmed, checked-out record on a
 * non-cancelled shift, oldest check-in first, then a Total row from confirmedServiceMinutes (overlaps
 * counted once, so it can be less than the sum of the rows). Records of other volunteers are never
 * included. Times are ISO 8601 UTC. Lines end with CRLF.
 */
export function hoursCsv(
  volunteerId: string,
  records: readonly AttendanceRecord[],
  shifts: readonly HoursCsvShift[],
): string {
  const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));
  const rows = records
    .filter((record) => record.volunteerId === volunteerId && record.confirmed)
    .flatMap((record) => {
      const shift = shiftsById.get(record.shiftId);
      if (!shift || shift.cancelled || record.checkOut === null) return [];
      const minutes = confirmedServiceMinutes(volunteerId, [record], [shift]);
      return [{ record, shift, checkOut: record.checkOut, minutes }];
    })
    .sort((a, b) => Date.parse(a.record.checkIn) - Date.parse(b.record.checkIn));
  const total = confirmedServiceMinutes(volunteerId, records, shifts);
  const lines = [
    HEADER,
    ...rows.map(({ record, shift, checkOut, minutes }) =>
      [shift.eventName, shift.start, shift.end, record.checkIn, checkOut, String(minutes)]
        .map(csvField)
        .join(","),
    ),
    `Total,,,,,${total}`,
  ];
  return lines.map((line) => line + CRLF).join("");
}
