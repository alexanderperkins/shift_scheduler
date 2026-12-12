import { isEventCategory, type EventCategory } from "@/lib/domain/event";
import type { FieldErrors } from "@/lib/domain/field-parsing";

export type EventInputField = "name" | "category" | "address";

/** Untrusted event fields from a form or action. Every field may be missing or of any type. */
export type EventInputRaw = { readonly [K in EventInputField]?: unknown };

/** A validated event input: trimmed text, a schema category, and null for a blank address. */
export type EventInput = {
  readonly name: string;
  readonly category: EventCategory;
  readonly address: string | null;
};

export type EventInputErrors = FieldErrors<EventInputField>;

export type EventInputResult =
  | { readonly ok: true; readonly value: EventInput }
  | { readonly ok: false; readonly errors: EventInputErrors };

export const EVENT_NAME_LIMIT = 120;
export const EVENT_ADDRESS_LIMIT = 200;

/**
 * Validates untrusted event input at the boundary (forms, Server Actions).
 * Name and category are required; the address is optional. Never mutates `raw`.
 */
export function validateEventInput(raw: EventInputRaw): EventInputResult {
  const errors: EventInputErrors = {};

  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (name === "") errors.name = "Event name is required.";
  else if (name.length > EVENT_NAME_LIMIT) {
    errors.name = `Event name must be ${EVENT_NAME_LIMIT} characters or fewer.`;
  }

  const category = raw.category;
  if (!isEventCategory(category)) errors.category = "Choose a category.";

  let address: string | null = null;
  if (raw.address !== undefined && raw.address !== null) {
    if (typeof raw.address !== "string") errors.address = "Address must be text.";
    else if (raw.address.trim().length > EVENT_ADDRESS_LIMIT) {
      errors.address = `Address must be ${EVENT_ADDRESS_LIMIT} characters or fewer.`;
    } else address = raw.address.trim() || null;
  }

  if (Object.keys(errors).length > 0 || !isEventCategory(category)) return { ok: false, errors };
  return { ok: true, value: { name, category, address } };
}
