/** Event categories. Mirrors the `EventCategory` enum in prisma/schema.prisma. */
export const EVENT_CATEGORIES = [
  "COMMUNITY",
  "EDUCATION",
  "ENVIRONMENT",
  "FUNDRAISING",
  "HEALTH",
  "ARTS_CULTURE",
  "SPORTS",
  "OTHER",
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const EVENT_CATEGORY_LABELS: Readonly<Record<EventCategory, string>> = {
  COMMUNITY: "Community",
  EDUCATION: "Education",
  ENVIRONMENT: "Environment",
  FUNDRAISING: "Fundraising",
  HEALTH: "Health",
  ARTS_CULTURE: "Arts & culture",
  SPORTS: "Sports",
  OTHER: "Other",
};

export function isEventCategory(value: unknown): value is EventCategory {
  return typeof value === "string" && (EVENT_CATEGORIES as readonly string[]).includes(value);
}

/** An event an org runs. Named OrgEvent so it doesn't shadow the DOM `Event` type. */
export type OrgEvent = {
  readonly id: string;
  readonly orgId: string;
  readonly name: string;
  readonly category: EventCategory;
  readonly address: string | null;
  /** Optional free text shown under the event name. Missing on fixtures that predate it. */
  readonly description?: string | null;
  /** Optional http(s) link to more information, opened in a new tab. */
  readonly link?: string | null;
  /** DRAFT until a schedule is published (#17). Missing on fixtures that predate it. */
  readonly status?: EventStatus;
};

/** Mirrors the `EventStatus` enum in prisma/schema.prisma. */
export type EventStatus = "DRAFT" | "PUBLISHED";
