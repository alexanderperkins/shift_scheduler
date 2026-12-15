import { describe, expect, it } from "vitest";
import type { DraftRun } from "@/lib/domain/draft-run";
import { draftResultMessage, REJECTION_LABEL } from "@/lib/organizer/draft-messages";

const item = { shiftId: "s1", volunteerId: "v1", reason: "Free" };

function saved(accepted: number, rejected: number) {
  const run: DraftRun = {
    id: "run-1",
    eventId: "e1",
    createdById: "u1",
    model: "rule-based",
    inputTokens: 0,
    outputTokens: 0,
    accepted: Array.from({ length: accepted }, () => item),
    rejected: Array.from({ length: rejected }, () => ({
      ...item,
      rejection: "shift-full" as const,
    })),
    createdAt: "2026-12-14T10:00:00.000Z",
  };
  return { status: "saved" as const, run };
}

describe("draftResultMessage", () => {
  it("counts proposals, with the right plural", () => {
    expect(draftResultMessage(saved(1, 0))).toBe("1 assignment proposed.");
    expect(draftResultMessage(saved(3, 2))).toBe(
      "3 assignments proposed, 2 rejected by the checks.",
    );
  });

  it("explains failures, denials and missing events", () => {
    expect(draftResultMessage({ status: "failed", message: "Claude declined." })).toBe(
      "Claude declined. Nothing was saved. Try again.",
    );
    expect(draftResultMessage({ status: "forbidden" })).toMatch(/Only organizers/);
    expect(draftResultMessage({ status: "not-found" })).toBe("This event no longer exists.");
    expect(draftResultMessage({ status: "cooling-down", retryAfterSeconds: 45 })).toBe(
      "A draft was just made for this event. Try again in 45 seconds.",
    );
    expect(draftResultMessage({ status: "cooling-down", retryAfterSeconds: 1 })).toBe(
      "A draft was just made for this event. Try again in 1 second.",
    );
  });

  it("has a label for every rejection reason", () => {
    expect(Object.values(REJECTION_LABEL).every((label) => label.length > 0)).toBe(true);
  });
});
