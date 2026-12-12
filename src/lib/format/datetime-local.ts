const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Converts an `<input type="datetime-local">` value, read in the runtime's local zone, to ISO 8601 UTC.
 * Blank or malformed values come back unchanged, so validateShiftInput reports them.
 */
export function localInputToIso(value: string): string {
  const match = LOCAL_INPUT.exec(value.trim());
  if (!match) return value;
  const [, y, mo, d, h, mi] = match.map(Number);
  const date = new Date(y, mo - 1, d, h, mi);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

/** Formats an ISO 8601 instant as an `<input type="datetime-local">` value in the runtime's local zone. */
export function isoToLocalInput(iso: string): string {
  const date = new Date(iso);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}
