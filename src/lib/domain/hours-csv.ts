import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { Shift } from "@/lib/domain/shift";

/** A shift as the hours export needs it: its window, whether it was cancelled, and its event's name. */
export type HoursCsvShift = Pick<Shift, "id" | "start" | "end" | "cancelled"> & {
  readonly eventName: string;
};

/**
 * Escapes one CSV field (RFC 4180), and defuses spreadsheet formulas: a field starting with
 * =, +, -, @, a tab or a carriage return gets a leading apostrophe, so Excel or Sheets shows it as text.
 */
export function csvField(_value: string): string {
  throw new Error("csvField is not implemented yet");
}

/**
 * The CSV of one volunteer's confirmed service hours: one row per confirmed, checked-out record on a
 * non-cancelled shift, oldest check-in first, then a Total row from confirmedServiceMinutes (overlaps
 * counted once, so it can be less than the sum of the rows). Records of other volunteers are never
 * included. Times are ISO 8601 UTC. Lines end with CRLF.
 */
export function hoursCsv(
  _volunteerId: string,
  _records: readonly AttendanceRecord[],
  _shifts: readonly HoursCsvShift[],
): string {
  throw new Error("hoursCsv is not implemented yet");
}
