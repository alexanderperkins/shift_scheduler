import type { DraftRejectionReason } from "@/lib/domain/draft";
import type { DraftScheduleResult } from "@/lib/organizer/draft-service";

/** Why the server rejected a proposal, in the organizer's words. */
export const REJECTION_LABEL: Readonly<Record<DraftRejectionReason, string>> = {
  "unknown-shift": "Not a shift of this event",
  "shift-cancelled": "Shift is cancelled",
  "shift-started": "Shift has already started",
  "already-assigned": "Already on this shift",
  "already-invited": "Already invited to this shift",
  "shift-full": "Shift is already full",
  overlap: "Overlaps another of their shifts",
  "not-volunteer": "Not a volunteer of this organization",
  "not-available": "Not available for the whole shift",
};

/** The line shown under the Draft schedule button after a run. */
export function draftResultMessage(result: DraftScheduleResult): string {
  switch (result.status) {
    case "saved": {
      const { accepted, rejected } = result.run;
      const kept = `${accepted.length} assignment${accepted.length === 1 ? "" : "s"} proposed`;
      return rejected.length === 0
        ? `${kept}.`
        : `${kept}, ${rejected.length} rejected by the checks.`;
    }
    case "failed":
      return `${result.message} Nothing was saved. Try again.`;
    case "cooling-down": {
      const s = result.retryAfterSeconds;
      return `A draft was just made for this event. Try again in ${s} second${s === 1 ? "" : "s"}.`;
    }
    case "forbidden":
      return "Only organizers of this event's organization can draft its schedule.";
    case "not-found":
      return "This event no longer exists.";
  }
}
