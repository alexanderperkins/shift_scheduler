import type { FieldErrors } from "@/lib/domain/field-parsing";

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

/** Validates untrusted availability input at the boundary (forms, Server Actions). Never mutates `raw`. */
export function validateAvailabilityInput(_raw: AvailabilityInputRaw): AvailabilityInputResult {
  throw new Error("not implemented");
}
