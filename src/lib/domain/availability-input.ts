import { parseInstant, type FieldErrors } from "@/lib/domain/field-parsing";

export type AvailabilityInputField = "start" | "end";

/** Untrusted availability fields from a form or action. Every field may be missing or of any type. */
export type AvailabilityInputRaw = { readonly [K in AvailabilityInputField]?: unknown };

/** A validated availability window: ISO 8601 UTC times, end > start, at most MAX_WINDOW_DAYS long. */
export type AvailabilityInput = { readonly start: string; readonly end: string };

export type AvailabilityInputErrors = FieldErrors<AvailabilityInputField>;

export type AvailabilityInputResult =
  | { readonly ok: true; readonly value: AvailabilityInput }
  | { readonly ok: false; readonly errors: AvailabilityInputErrors };

/** The longest window a volunteer can enter in one go. */
export const MAX_WINDOW_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Validates untrusted availability input at the boundary (forms, Server Actions). Never mutates `raw`. */
export function validateAvailabilityInput(raw: AvailabilityInputRaw): AvailabilityInputResult {
  const start = parseInstant(raw.start, "Start time");
  const end = parseInstant(raw.end, "End time");

  const errors: AvailabilityInputErrors = {};
  if ("error" in start) errors.start = start.error;
  if ("error" in end) errors.end = end.error;
  if (!("value" in start && "value" in end)) return { ok: false, errors };

  if (end.value === start.value) errors.end = "End can't equal start.";
  else if (end.value < start.value) errors.end = "End must be after start.";
  else if (end.value - start.value > MAX_WINDOW_DAYS * DAY_MS) {
    errors.end = `A window can be at most ${MAX_WINDOW_DAYS} days long.`;
  }
  if (errors.end) return { ok: false, errors };

  return {
    ok: true,
    value: { start: new Date(start.value).toISOString(), end: new Date(end.value).toISOString() },
  };
}
