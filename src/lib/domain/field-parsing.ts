/** Field-level error messages, keyed by form field name. */
export type FieldErrors<F extends string> = Partial<Record<F, string>>;

/** The outcome of parsing one untrusted field. */
export type Parsed<T> = { readonly value: T } | { readonly error: string };

/** True for a missing value: undefined, null, or a string of only whitespace. */
export function isBlank(value: unknown): boolean {
  return (
    value === undefined || value === null || (typeof value === "string" && value.trim() === "")
  );
}

/** Parses a required whole number from a number or a numeric string. */
export function parseWholeNumber(value: unknown, label: string): Parsed<number> {
  if (isBlank(value)) return { error: `${label} is required.` };
  const n =
    typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : NaN;
  if (!Number.isInteger(n)) return { error: `${label} must be a whole number.` };
  return { value: n };
}

/**
 * ISO 8601 date-time with an explicit UTC offset. A time without one ("2026-12-19T09:00")
 * names a different instant in every time zone, so the boundary must add the offset.
 */
const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** Parses a required date-time to epoch milliseconds. */
export function parseInstant(value: unknown, label: string): Parsed<number> {
  if (isBlank(value)) return { error: `${label} is required.` };
  const text = typeof value === "string" ? value.trim() : "";
  const ms = ISO_WITH_OFFSET.test(text) ? Date.parse(text) : NaN;
  if (Number.isNaN(ms)) return { error: `${label} must be a valid date and time.` };
  return { value: ms };
}
