import type { EventCategory, OrgEvent } from "@/lib/domain/event";
import type { EventInput } from "@/lib/domain/event-input";

/** What Browse events (#21) asks for. Values must already be validated (`parseBrowseFilters`). */
export type PublishedEventFilter = {
  /** Only events of these orgs. None means no events. */
  readonly orgIds: readonly string[];
  /** Only events in one of these categories. Empty means every category. */
  readonly categories: readonly EventCategory[];
  /** Only events whose name contains this text, ignoring case. Empty means any name. */
  readonly name: string;
};

/** Data-access boundary for events. In-memory for tests and no-DB runs; Prisma when DATABASE_URL is set. */
export interface EventRepository {
  /** One org's events, ordered by name then id. */
  listByOrg(orgId: string): Promise<OrgEvent[]>;
  /** PUBLISHED events that match `filter`, ordered by name then id. Drafts are never listed. */
  listPublished(filter: PublishedEventFilter): Promise<OrgEvent[]>;
  get(id: string): Promise<OrgEvent | null>;
  /** `input` must already be validated. */
  create(orgId: string, input: EventInput): Promise<OrgEvent>;
  /** Changes name, category and address. The org never changes. */
  update(id: string, input: EventInput): Promise<OrgEvent>;
  /** Sets the event's status to PUBLISHED (#17). */
  publish(id: string): Promise<void>;
}
