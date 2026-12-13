import type { Availability, AvailabilityWindow } from "@/lib/domain/availability";

/** Data-access boundary for availability windows. In-memory for tests and no-DB runs; Prisma when DATABASE_URL is set. */
export interface AvailabilityRepository {
  /** One volunteer's windows, ordered by start time then id. */
  listByVolunteer(volunteerId: string): Promise<Availability[]>;
  /** Every volunteer's windows, ordered by volunteer, then start time, then id. For the AI draft (#16). */
  listAll(): Promise<Availability[]>;
  /**
   * Saves `window` and, in the same transaction, deletes the windows in `absorbedIds` that belong
   * to the same volunteer (ids of other volunteers' windows are left alone). `window` must already be validated.
   */
  add(window: AvailabilityWindow, absorbedIds: readonly string[]): Promise<Availability>;
  /** Deletes window `id` only if it belongs to `volunteerId`. True when a window was deleted. */
  remove(volunteerId: string, id: string): Promise<boolean>;
}
