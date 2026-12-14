import { byStartThenId } from "@/lib/domain/conflicts";
import {
  validateDraft,
  type DraftValidationInput,
  type ProposedAssignment,
} from "@/lib/domain/draft";

/** The rule-based drafter's input: everything validateDraft needs except the proposals. */
export type RuleBasedDraftInput = Omit<DraftValidationInput, "proposed">;

/** Locale-independent string order, so output never depends on the runtime's locale. */
function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * A deterministic draft, used when no Anthropic API key is set. Goes through the event's shifts by
 * start time and fills each one up to minStaff, picking the volunteer with the fewest shifts in this
 * event first (then by id), and only someone validateDraft accepts. It only adds people: shifts that
 * are covered, cancelled or started are left alone.
 */
export function planRuleBasedDraft(input: RuleBasedDraftInput): ProposedAssignment[] {
  const eventShifts = input.shifts
    .filter((shift) => shift.eventId === input.eventId)
    .sort(byStartThenId);
  const load = new Map<string, number>(input.volunteerIds.map((id) => [id, 0]));
  for (const shift of eventShifts) {
    if (shift.cancelled) continue;
    for (const id of shift.assignedVolunteerIds) load.set(id, (load.get(id) ?? 0) + 1);
  }

  const proposed: ProposedAssignment[] = [];
  for (const shift of eventShifts) {
    let missing = shift.minStaff - shift.assignedVolunteerIds.length;
    const candidates = [...input.volunteerIds].sort(
      (a, b) => (load.get(a) ?? 0) - (load.get(b) ?? 0) || compareStrings(a, b),
    );
    for (const volunteerId of candidates) {
      if (missing <= 0) break;
      const others = load.get(volunteerId) ?? 0;
      const proposal: ProposedAssignment = {
        shiftId: shift.id,
        volunteerId,
        reason:
          others === 0
            ? "Free for the whole shift and has no other shift at this event yet."
            : `Free for the whole shift; has ${others} other shift${others === 1 ? "" : "s"} at this event, the fewest among those free.`,
      };
      const check = validateDraft({ ...input, proposed: [...proposed, proposal] });
      if (check.rejected.length > 0) continue;
      proposed.push(proposal);
      load.set(volunteerId, others + 1);
      missing -= 1;
    }
  }
  return proposed;
}
