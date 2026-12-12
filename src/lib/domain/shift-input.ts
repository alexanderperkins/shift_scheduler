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

export type ShiftInputErrors = Partial<Record<ShiftInputField, string>>;

export type ShiftInputResult =
  | { readonly ok: true; readonly value: ShiftInput }
  | { readonly ok: false; readonly errors: ShiftInputErrors };

const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export function validateShiftInput(raw: ShiftInputRaw): ShiftInputResult {
  const errors: ShiftInputErrors = {};

  let start: number | undefined;
  if (raw.start === undefined || raw.start === null || (typeof raw.start === "string" && raw.start.trim() === "")) {
    errors.start = "Start time is required.";
  } else if (typeof raw.start !== "string" || !ISO_WITH_OFFSET.test(raw.start.trim()) || Number.isNaN(Date.parse(raw.start.trim()))) {
    errors.start = "Start time must be a valid date and time.";
  } else {
    start = Date.parse(raw.start.trim());
  }

  let end: number | undefined;
  if (raw.end === undefined || raw.end === null || (typeof raw.end === "string" && raw.end.trim() === "")) {
    errors.end = "End time is required.";
  } else if (typeof raw.end !== "string" || !ISO_WITH_OFFSET.test(raw.end.trim()) || Number.isNaN(Date.parse(raw.end.trim()))) {
    errors.end = "End time must be a valid date and time.";
  } else {
    end = Date.parse(raw.end.trim());
  }

  if (start !== undefined && end !== undefined) {
    if (end === start) errors.end = "End can't equal start.";
    else if (end < start) errors.end = "End must be after start.";
  }

  let minStaff: number | undefined;
  if (raw.minStaff === undefined || raw.minStaff === null || (typeof raw.minStaff === "string" && raw.minStaff.trim() === "")) {
    errors.minStaff = "Min staff is required.";
  } else {
    const n = typeof raw.minStaff === "number" ? raw.minStaff : typeof raw.minStaff === "string" ? Number(raw.minStaff.trim()) : NaN;
    if (!Number.isInteger(n)) errors.minStaff = "Min staff must be a whole number.";
    else if (n < 0) errors.minStaff = "Min staff can't be negative.";
    else if (n > 1000) errors.minStaff = "Min staff can't be more than 1000.";
    else minStaff = n;
  }

  let maxStaff: number | undefined;
  if (raw.maxStaff === undefined || raw.maxStaff === null || (typeof raw.maxStaff === "string" && raw.maxStaff.trim() === "")) {
    errors.maxStaff = "Max staff is required.";
  } else {
    const n = typeof raw.maxStaff === "number" ? raw.maxStaff : typeof raw.maxStaff === "string" ? Number(raw.maxStaff.trim()) : NaN;
    if (!Number.isInteger(n)) errors.maxStaff = "Max staff must be a whole number.";
    else if (n < 0) errors.maxStaff = "Max staff can't be negative.";
    else if (n > 1000) errors.maxStaff = "Max staff can't be more than 1000.";
    else maxStaff = n;
  }

  if (minStaff !== undefined && maxStaff !== undefined && minStaff > maxStaff) {
    errors.maxStaff = `Max staff must be at least min staff (${minStaff}).`;
  }

  if (start === undefined || end === undefined || minStaff === undefined || maxStaff === undefined || Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: { start: new Date(start).toISOString(), end: new Date(end).toISOString(), minStaff, maxStaff },
  };
}
