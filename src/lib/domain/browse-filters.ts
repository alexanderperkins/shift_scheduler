import { EVENT_CATEGORIES, type EventCategory } from "@/lib/domain/event";

/** The longest name search Browse events (#21) accepts; longer text is cut, not rejected. */
export const BROWSE_NAME_MAX_LENGTH = 100;

/** The Browse events filters, read from the URL. */
export type BrowseFilters = {
  /** Chosen categories, in EVENT_CATEGORIES order, without repeats. Empty means every category. */
  readonly categories: EventCategory[];
  /** Trimmed name search, at most BROWSE_NAME_MAX_LENGTH characters. Empty means any name. */
  readonly name: string;
};

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/**
 * Reads `?category=…&category=…&q=…` (untrusted). Unknown categories and non-string values are
 * ignored, so a bad link still shows events instead of an error.
 */
export function parseBrowseFilters(query: { category?: unknown; q?: unknown }): BrowseFilters {
  const chosen = new Set(strings(query.category));
  const [q = ""] = strings(query.q);
  return {
    categories: EVENT_CATEGORIES.filter((category) => chosen.has(category)),
    name: q.trim().slice(0, BROWSE_NAME_MAX_LENGTH),
  };
}
