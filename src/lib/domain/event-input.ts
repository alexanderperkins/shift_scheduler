import { isEventCategory, type EventCategory } from "@/lib/domain/event";
import type { FieldErrors } from "@/lib/domain/field-parsing";

export type EventInputField = "name" | "category" | "address" | "description" | "link";

/** Untrusted event fields from a form or action. Every field may be missing or of any type. */
export type EventInputRaw = { readonly [K in EventInputField]?: unknown };

/** A validated event input: trimmed text, a schema category, and null for a blank optional field. */
export type EventInput = {
  readonly name: string;
  readonly category: EventCategory;
  readonly address: string | null;
  readonly description: string | null;
  readonly link: string | null;
};

export type EventInputErrors = FieldErrors<EventInputField>;

export type EventInputResult =
  | { readonly ok: true; readonly value: EventInput }
  | { readonly ok: false; readonly errors: EventInputErrors };

export const EVENT_NAME_LIMIT = 120;
export const EVENT_ADDRESS_LIMIT = 200;
export const EVENT_DESCRIPTION_LIMIT = 2000;
export const EVENT_LINK_LIMIT = 500;

type Optional = { value: string | null } | { error: string };

/** An optional text field: null when missing or blank, else trimmed and at most `limit` characters. */
function optionalText(raw: unknown, label: string, limit: number): Optional {
  if (raw === undefined || raw === null) return { value: null };
  if (typeof raw !== "string") return { error: `${label} must be text.` };
  const value = raw.trim();
  if (value.length > limit) return { error: `${label} must be ${limit} characters or fewer.` };
  return { value: value || null };
}

/** True for an absolute http: or https: URL. Anything else (javascript:, data:, relative) is refused. */
function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Validates untrusted event input at the boundary (forms, Server Actions).
 * Name and category are required; the address, description and http(s) link are optional.
 * Never mutates `raw`.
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

  const description = optionalText(raw.description, "Description", EVENT_DESCRIPTION_LIMIT);
  if ("error" in description) errors.description = description.error;

  const link = optionalText(raw.link, "Link", EVENT_LINK_LIMIT);
  if ("error" in link) errors.link = link.error;
  else if (link.value !== null && !isWebUrl(link.value)) {
    errors.link = "Enter a link that starts with http:// or https://.";
  }

  if (
    Object.keys(errors).length > 0 ||
    !isEventCategory(category) ||
    "error" in description ||
    "error" in link
  ) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: { name, category, address, description: description.value, link: link.value },
  };
}
