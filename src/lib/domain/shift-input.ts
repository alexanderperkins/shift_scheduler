import {
  isBlank,
  parseWholeNumber,
  type FieldErrors,
  type Parsed,
} from "@/lib/domain/field-parsing";

export type ShiftInputField = "start" | "end" | "minStaff" | "maxStaff";

/** Untrusted shift fields from a form or action. Every field may be missing or of any type. */
export type ShiftInputRaw = { readonly [K in ShiftInputField]?: unknown };

/** A validated shift input: ISO 8601 UTC times with end > start, and 0 ≤ minStaff ≤ maxStaff. */
export type ShiftInput = {
  readonly start: string;
  readonly end: string;
  readonly minStaff: number;
  readonly maxStaff: number;
};

export type ShiftInputErrors = FieldErrors<ShiftInputField>;

export type ShiftInputResult =
  | { readonly ok: true; readonly value: ShiftInput }
  | { readonly ok: false; readonly errors: ShiftInputErrors };

/** Upper bound on staff counts: keeps values sane and inside the database's Int column. */
export const STAFF_LIMIT = 1000;

/**
 * ISO 8601 date-time with an explicit UTC offset. A time without one ("2026-12-19T09:00")
 * names a different instant in every time zone, so the boundary must add the offset.
 */
const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** Parses a required date-time to epoch milliseconds. */
function parseInstant(value: unknown, label: string): Parsed<number> {
  if (isBlank(value)) return { error: `${label} is required.` };
  const text = typeof value === "string" ? value.trim() : "";
  const ms = ISO_WITH_OFFSET.test(text) ? Date.parse(text) : NaN;
  if (Number.isNaN(ms)) return { error: `${label} must be a valid date and time.` };
  return { value: ms };
}

/** Parses a required staff count: a whole number from 0 to STAFF_LIMIT. */
function parseStaffCount(value: unknown, label: string): Parsed<number> {
  const parsed = parseWholeNumber(value, label);
  if ("error" in parsed) return parsed;
  if (parsed.value < 0) return { error: `${label} can't be negative.` };
  if (parsed.value > STAFF_LIMIT) return { error: `${label} can't be more than ${STAFF_LIMIT}.` };
  return parsed;
}

/**
 * Validates untrusted shift input at the boundary (forms, Server Actions).
 * Rules: all fields required, end > start, and 0 ≤ minStaff ≤ maxStaff. Never mutates `raw`.
 */
export function validateShiftInput(raw: ShiftInputRaw): ShiftInputResult {
  const start = parseInstant(raw.start, "Start time");
  const end = parseInstant(raw.end, "End time");
  const minStaff = parseStaffCount(raw.minStaff, "Min staff");
  const maxStaff = parseStaffCount(raw.maxStaff, "Max staff");

  const errors: ShiftInputErrors = {};
  if ("error" in start) errors.start = start.error;
  if ("error" in end) errors.end = end.error;
  if ("error" in minStaff) errors.minStaff = minStaff.error;
  if ("error" in maxStaff) errors.maxStaff = maxStaff.error;

  if ("value" in start && "value" in end) {
    if (end.value === start.value) errors.end = "End can't equal start.";
    else if (end.value < start.value) errors.end = "End must be after start.";
  }
  if ("value" in minStaff && "value" in maxStaff && minStaff.value > maxStaff.value) {
    errors.maxStaff = `Max staff must be at least min staff (${minStaff.value}).`;
  }

  if (
    Object.keys(errors).length > 0 ||
    !("value" in start && "value" in end && "value" in minStaff && "value" in maxStaff)
  ) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      start: new Date(start.value).toISOString(),
      end: new Date(end.value).toISOString(),
      minStaff: minStaff.value,
      maxStaff: maxStaff.value,
    },
  };
}
