import { REJECTION_LABEL } from "@/lib/organizer/draft-messages";
import type {
  EditDraftResult,
  InviteResult,
  PublishResult,
  RemoveResult,
} from "@/lib/organizer/publish-service";
import type { RespondResult } from "@/lib/volunteer/inbox-service";

const FORBIDDEN = "Only organizers of this event's organization can do that.";
const GONE = "That is no longer there. Refresh the page.";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The line shown after removing or replacing a proposal. */
export function editDraftMessage(result: EditDraftResult): string {
  switch (result.status) {
    case "saved":
      return "Draft updated.";
    case "rejected":
      return `Can't use that volunteer: ${REJECTION_LABEL[result.rejection]}.`;
    case "published":
      return "This draft was already published, so it can't change.";
    case "no-draft":
      return "There is no draft for this event.";
    case "forbidden":
      return FORBIDDEN;
    case "not-found":
      return GONE;
  }
}

/** The line shown after Publish. */
export function publishMessage(result: PublishResult): string {
  switch (result.status) {
    case "published": {
      const sent = `Published. ${plural(result.sent, "invitation")} sent`;
      return result.rejected.length === 0
        ? `${sent}.`
        : `${sent}; ${result.rejected.length} no longer passed the checks.`;
    }
    case "already-published":
      return "This draft was already published.";
    case "no-draft":
      return "Draft a schedule first.";
    case "forbidden":
      return FORBIDDEN;
    case "not-found":
      return GONE;
  }
}

export function inviteMessage(result: InviteResult): string {
  switch (result.status) {
    case "invited":
      return "Invitation sent.";
    case "rejected":
      return `Can't invite: ${REJECTION_LABEL[result.rejection]}.`;
    case "forbidden":
      return FORBIDDEN;
    case "not-found":
      return GONE;
  }
}

const REMOVE_BLOCKED: Readonly<
  Record<Extract<RemoveResult, { status: "blocked" }>["reason"], string>
> = {
  "shift-started": "The shift has started, so nobody can be removed.",
  "checked-in": "They have checked in, so they can't be removed.",
  "not-assigned": "They are not on this shift.",
};

export function removeMessage(result: RemoveResult): string {
  switch (result.status) {
    case "removed":
      return "Removed. They have been notified.";
    case "blocked":
      return REMOVE_BLOCKED[result.reason];
    case "forbidden":
      return FORBIDDEN;
    case "not-found":
      return GONE;
  }
}

const BLOCKED: Readonly<Record<string, string>> = {
  "shift-cancelled": "The shift was cancelled.",
  "shift-started": "The shift has already started.",
  "already-assigned": "You're already on this shift.",
  "shift-full": "The shift is full now.",
  overlap: "It overlaps another shift you're on.",
  "not-pending": "You already answered this invitation.",
};

/** The line a volunteer sees after Accept or Decline. */
export function respondMessage(result: RespondResult): string {
  switch (result.status) {
    case "accepted":
      return "You're on the shift.";
    case "declined":
      return "Declined.";
    case "blocked":
      return `Can't accept: ${BLOCKED[result.reason] ?? "the shift can't take you now."}`;
    case "forbidden":
      return "Only volunteers of this organization can accept.";
    case "not-found":
      return GONE;
  }
}
