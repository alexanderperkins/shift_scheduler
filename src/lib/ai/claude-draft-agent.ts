import type Anthropic from "@anthropic-ai/sdk";
import {
  DraftAgentError,
  type DraftAgent,
  type DraftAgentInput,
  type DraftAgentResult,
} from "@/lib/ai/draft-agent";
import { byStartThenId } from "@/lib/domain/conflicts";
import type { ProposedAssignment } from "@/lib/domain/draft";

export const DRAFT_MODEL = "claude-opus-5-5";

/** One Messages API call. The app passes the SDK client's; tests pass a scripted fake. */
export type CreateMessage = (
  params: Anthropic.Beta.MessageCreateParamsNonStreaming,
) => Promise<Anthropic.Beta.BetaMessage>;

export type ClaudeDraftAgentOptions = {
  /** Requests to the model before giving up. Each request is one turn of the tool loop. */
  readonly maxTurns?: number;
};

const MAX_ASSIGNMENTS = 500;
const MAX_REASON_LENGTH = 500;

const SYSTEM = `You draft volunteer schedules for one event of a volunteer organization.
Use the tools to read the event's open shifts, its volunteers, their availability and the times they are already busy.
Then call submit_draft once with your proposed assignments.

Rules:
- Only add volunteers to shifts that list_open_shifts returns, and never more than a shift's openSpots.
- Never remove, move or replace anyone already on a shift.
- Only propose a volunteer for a shift their availability covers from its start to its end.
- Never give a volunteer two shifts that overlap in time, including the busy times from get_volunteer_commitments. Back-to-back shifts are fine.
- Fill each shift up to minStaff first, then spread shifts fairly so nobody gets far more than others.
- It is fine to leave a shift short when nobody fits.
- Give every assignment a short, specific reason (one sentence) that an organizer can check.
Every proposal is checked again on the server and rejected if it breaks a rule.`;

const NO_INPUT = { type: "object", properties: {}, additionalProperties: false } as const;
const VOLUNTEER_INPUT = {
  type: "object",
  properties: {
    volunteerId: { type: "string", description: "A volunteerId from list_volunteers." },
  },
  required: ["volunteerId"],
  additionalProperties: false,
} as const;

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "list_open_shifts",
    description:
      "The event's shifts that can still take volunteers: not cancelled, not started and not full. Times are ISO 8601 UTC, half-open [start, end).",
    input_schema: NO_INPUT,
    strict: true,
  },
  {
    name: "list_volunteers",
    description:
      "The organization's volunteers, with how many shifts each already has at this event.",
    input_schema: NO_INPUT,
    strict: true,
  },
  {
    name: "get_availability",
    description:
      "The times one volunteer said they can work (ISO 8601 UTC). A shift fits only if one window covers it fully.",
    input_schema: VOLUNTEER_INPUT,
    strict: true,
  },
  {
    name: "get_volunteer_commitments",
    description:
      "The times one volunteer is already on a shift, at this or any other event. New shifts must not overlap them.",
    input_schema: VOLUNTEER_INPUT,
    strict: true,
  },
  {
    name: "submit_draft",
    description: "Submit the finished draft. Call it once, at the end.",
    input_schema: {
      type: "object",
      properties: {
        assignments: {
          type: "array",
          items: {
            type: "object",
            properties: {
              shiftId: { type: "string" },
              volunteerId: { type: "string" },
              reason: { type: "string", description: "One sentence on why this person fits." },
            },
            required: ["shiftId", "volunteerId", "reason"],
            additionalProperties: false,
          },
        },
      },
      required: ["assignments"],
      additionalProperties: false,
    },
    strict: true,
  },
];

type ToolOutcome = { readonly isError: boolean; readonly body: unknown };

const ok = (body: unknown): ToolOutcome => ({ isError: false, body });
const fail = (message: string): ToolOutcome => ({ isError: true, body: { error: message } });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The volunteer named by the tool input, only if they are one of this org's volunteers. */
function volunteerFrom(input: DraftAgentInput, toolInput: unknown): string | null {
  const id = isRecord(toolInput) ? toolInput.volunteerId : undefined;
  return typeof id === "string" && input.volunteerIds.includes(id) ? id : null;
}

/** The model's submission, checked for shape only; validateDraft checks the rules afterwards. */
function parseSubmission(toolInput: unknown): ProposedAssignment[] | string {
  const list = isRecord(toolInput) ? toolInput.assignments : undefined;
  if (!Array.isArray(list)) return "assignments must be an array";
  if (list.length > MAX_ASSIGNMENTS) return `at most ${MAX_ASSIGNMENTS} assignments`;
  const parsed: ProposedAssignment[] = [];
  for (const item of list) {
    if (!isRecord(item)) return "each assignment must be an object";
    const { shiftId, volunteerId, reason } = item;
    if (typeof shiftId !== "string" || typeof volunteerId !== "string") {
      return "each assignment needs a shiftId and a volunteerId";
    }
    if (typeof reason !== "string" || reason.trim() === "") return "each assignment needs a reason";
    parsed.push({ shiftId, volunteerId, reason: reason.trim().slice(0, MAX_REASON_LENGTH) });
  }
  return parsed;
}

function runReadTool(input: DraftAgentInput, name: string, toolInput: unknown): ToolOutcome {
  const now = Date.parse(input.now);
  const eventShifts = input.shifts
    .filter((s) => s.eventId === input.eventId && !s.cancelled)
    .sort(byStartThenId);
  switch (name) {
    case "list_open_shifts":
      return ok(
        eventShifts
          .filter((s) => Date.parse(s.start) > now && s.assignedVolunteerIds.length < s.maxStaff)
          .map((s) => ({
            shiftId: s.id,
            start: s.start,
            end: s.end,
            minStaff: s.minStaff,
            maxStaff: s.maxStaff,
            assignedCount: s.assignedVolunteerIds.length,
            openSpots: s.maxStaff - s.assignedVolunteerIds.length,
          })),
      );
    case "list_volunteers":
      return ok(
        input.volunteers.map((v) => ({
          volunteerId: v.id,
          name: v.name,
          shiftsAtThisEvent: eventShifts.filter((s) => s.assignedVolunteerIds.includes(v.id))
            .length,
        })),
      );
    case "get_availability": {
      const id = volunteerFrom(input, toolInput);
      if (!id) return fail("unknown volunteerId");
      return ok(
        input.availability
          .filter((w) => w.volunteerId === id)
          .map((w) => ({ start: w.start, end: w.end })),
      );
    }
    case "get_volunteer_commitments": {
      const id = volunteerFrom(input, toolInput);
      if (!id) return fail("unknown volunteerId");
      // Busy times only: other events' ids, names and details never reach the model.
      return ok(
        input.shifts
          .filter((s) => !s.cancelled && s.assignedVolunteerIds.includes(id))
          .sort(byStartThenId)
          .map((s) => ({ start: s.start, end: s.end })),
      );
    }
    default:
      return fail(`unknown tool ${name}`);
  }
}

function eventPrompt(input: DraftAgentInput): string {
  return `Draft a schedule for the event "${input.eventName}". The time now is ${input.now}.`;
}

/** A drafter that runs Claude in a tool loop over read-only tools on data already scoped to one org. */
export function createClaudeDraftAgent(
  create: CreateMessage,
  { maxTurns = 12 }: ClaudeDraftAgentOptions = {},
): DraftAgent {
  return {
    async draft(input): Promise<DraftAgentResult> {
      const messages: Anthropic.Beta.BetaMessageParam[] = [
        { role: "user", content: eventPrompt(input) },
      ];
      let inputTokens = 0;
      let outputTokens = 0;

      for (let turn = 0; turn < maxTurns; turn += 1) {
        let response: Anthropic.Beta.BetaMessage;
        try {
          response = await create({
            model: DRAFT_MODEL,
            max_tokens: 16000,
            system: SYSTEM,
            output_config: { effort: "medium" },
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            tools: TOOLS,
            messages,
          });
        } catch (error) {
          throw new DraftAgentError("The Claude API request failed.", { cause: error });
        }
        const { usage } = response;
        inputTokens +=
          usage.input_tokens +
          (usage.cache_creation_input_tokens ?? 0) +
          (usage.cache_read_input_tokens ?? 0);
        outputTokens += usage.output_tokens;

        if (response.stop_reason === "refusal") {
          throw new DraftAgentError("Claude declined to draft this schedule.");
        }
        const calls = response.content.filter(
          (block): block is Anthropic.Beta.BetaToolUseBlock => block.type === "tool_use",
        );
        if (calls.length === 0) throw new DraftAgentError("Claude ended without a draft.");

        const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
        for (const call of calls) {
          let outcome: ToolOutcome;
          if (call.name === "submit_draft") {
            const submission = parseSubmission(call.input);
            if (typeof submission !== "string") {
              return { proposed: submission, model: response.model, inputTokens, outputTokens };
            }
            outcome = fail(submission);
          } else {
            outcome = runReadTool(input, call.name, call.input);
          }
          results.push({
            type: "tool_result",
            tool_use_id: call.id,
            content: JSON.stringify(outcome.body),
            ...(outcome.isError && { is_error: true }),
          });
        }
        messages.push({ role: "assistant", content: response.content });
        messages.push({ role: "user", content: results });
      }
      throw new DraftAgentError(`Claude did not finish the draft within ${maxTurns} turns.`);
    },
  };
}
