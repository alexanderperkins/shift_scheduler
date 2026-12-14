import type { OrgEvent } from "@/lib/domain/event";
import type { EventInput } from "@/lib/domain/event-input";

/** Data-access boundary for events. In-memory for tests and no-DB runs; Prisma when DATABASE_URL is set. */
export interface EventRepository {
  /** One org's events, ordered by name then id. */
  listByOrg(orgId: string): Promise<OrgEvent[]>;
  get(id: string): Promise<OrgEvent | null>;
  /** `input` must already be validated. */
  create(orgId: string, input: EventInput): Promise<OrgEvent>;
  /** Changes name, category and address. The org never changes. */
  update(id: string, input: EventInput): Promise<OrgEvent>;
  /** Sets the event's status to PUBLISHED (#17). */
  publish(id: string): Promise<void>;
}
