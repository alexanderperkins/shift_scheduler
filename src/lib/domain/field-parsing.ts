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
