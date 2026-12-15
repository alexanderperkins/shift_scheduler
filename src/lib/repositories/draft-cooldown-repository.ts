export type DraftCooldownClaim =
  { readonly claimed: true } | { readonly claimed: false; readonly retryAfterSeconds: number };

/** When each event's last paid draft started (issue #16). Roles are checked by the caller. */
export interface DraftCooldownRepository {
  /**
   * Records `now` as the event's last paid draft start, but only if draftCooldownLeft allows it,
   * as one atomic step: of two claims at the same moment, only one succeeds.
   */
  claim(eventId: string, now: string): Promise<DraftCooldownClaim>;
}
