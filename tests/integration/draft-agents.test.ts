import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import {
  createClaudeDraftAgent,
  DRAFT_MODEL,
  type CreateMessage,
} from "@/lib/ai/claude-draft-agent";
import { DraftAgentError, type DraftAgentInput } from "@/lib/ai/draft-agent";
import { ruleBasedDraftAgent } from "@/lib/ai/rule-based-draft-agent";
import type { Shift } from "@/lib/domain/shift";

const at = (hhmm: string) => `2026-12-05T${hhmm}:00.000Z`;

function makeShift(id: string, start: string, end: string, overrides: Partial<Shift> = {}): Shift {
  return {
    id,
    eventId: "evt-1",
    start: at(start),
    end: at(end),
    minStaff: 1,
    maxStaff: 2,
    cancelled: false,
    assignedVolunteerIds: [],
    ...overrides,
  };
}

const INPUT: DraftAgentInput = {
  eventId: "evt-1",
  eventName: "Food drive",
  shifts: [
    makeShift("setup", "09:00", "11:00"),
    makeShift("full", "11:00", "12:00", { maxStaff: 1, assignedVolunteerIds: ["vol-b"] }),
    makeShift("gone", "12:00", "13:00", { cancelled: true }),
    makeShift("secret", "09:30", "10:00", {
      eventId: "evt-other",
      assignedVolunteerIds: ["vol-b"],
    }),
  ],
  availability: [
    { volunteerId: "vol-a", start: at("08:00"), end: at("12:00") },
    { volunteerId: "vol-b", start: at("08:00"), end: at("18:00") },
  ],
  volunteerIds: ["vol-a", "vol-b"],
  volunteers: [
    { id: "vol-a", name: "Ana" },
    { id: "vol-b", name: "Ben" },
  ],
  now: "2026-12-01T00:00:00.000Z",
};

type ToolCall = { readonly id: string; readonly name: string; readonly input: unknown };

function reply(
  calls: readonly ToolCall[],
  usage = { input_tokens: 100, output_tokens: 20 },
  stop_reason = "tool_use",
): Anthropic.Beta.BetaMessage {
  return {
    id: "msg",
    type: "message",
    role: "assistant",
    model: DRAFT_MODEL,
    stop_reason,
    content: calls.map((c) => ({ type: "tool_use", ...c })),
    usage: { cache_creation_input_tokens: 5, cache_read_input_tokens: 10, ...usage },
  } as unknown as Anthropic.Beta.BetaMessage;
}

/** A fake Messages API that plays back scripted replies and records every request. */
function scripted(replies: readonly Anthropic.Beta.BetaMessage[]) {
  const requests: Anthropic.Beta.MessageCreateParamsNonStreaming[] = [];
  const create: CreateMessage = async (params) => {
    requests.push(structuredClone(params));
    const next = replies[requests.length - 1];
    if (!next) throw new Error("no more scripted replies");
    return next;
  };
  return { create, requests };
}

/** The JSON tool results sent back in request `n`, by tool_use id. */
function toolResults(request: Anthropic.Beta.MessageCreateParamsNonStreaming | undefined) {
  const last = request?.messages.at(-1);
  const blocks = Array.isArray(last?.content) ? last.content : [];
  return Object.fromEntries(
    blocks.flatMap((b) =>
      b.type === "tool_result"
        ? [[b.tool_use_id, { isError: b.is_error ?? false, body: JSON.parse(String(b.content)) }]]
        : [],
    ),
  );
}

const submit = (assignments: unknown): ToolCall => ({
  id: "t-submit",
  name: "submit_draft",
  input: { assignments },
});

describe("Claude draft agent", () => {
  it("reads the event through its tools, then returns the submitted draft with model and token usage", async () => {
    const { create, requests } = scripted([
      reply([
        { id: "t1", name: "list_open_shifts", input: {} },
        { id: "t2", name: "list_volunteers", input: {} },
        { id: "t3", name: "get_availability", input: { volunteerId: "vol-a" } },
        { id: "t4", name: "get_volunteer_commitments", input: { volunteerId: "vol-b" } },
      ]),
      reply([submit([{ shiftId: "setup", volunteerId: "vol-a", reason: "Free 8 to 12" }])], {
        input_tokens: 300,
        output_tokens: 40,
      }),
    ]);

    const result = await createClaudeDraftAgent(create).draft(INPUT);

    expect(result).toEqual({
      proposed: [{ shiftId: "setup", volunteerId: "vol-a", reason: "Free 8 to 12" }],
      model: DRAFT_MODEL,
      inputTokens: 100 + 15 + 300 + 15,
      outputTokens: 60,
    });
    const results = toolResults(requests[1]);
    expect(results.t1?.body).toEqual([
      {
        shiftId: "setup",
        start: at("09:00"),
        end: at("11:00"),
        minStaff: 1,
        maxStaff: 2,
        assignedCount: 0,
        openSpots: 2,
      },
    ]);
    expect(results.t2?.body).toEqual([
      { volunteerId: "vol-a", name: "Ana", shiftsAtThisEvent: 0 },
      { volunteerId: "vol-b", name: "Ben", shiftsAtThisEvent: 1 },
    ]);
    expect(results.t3?.body).toEqual([{ start: at("08:00"), end: at("12:00") }]);
    // Other events' shifts are only busy times: no ids, names or event details leak to the model.
    expect(results.t4?.body).toEqual([
      { start: at("09:30"), end: at("10:00") },
      { start: at("11:00"), end: at("12:00") },
    ]);
  });

  it("sends the model, the fallback beta, strict read-only tools and the event in the request", async () => {
    const { create, requests } = scripted([reply([submit([])])]);

    await createClaudeDraftAgent(create).draft(INPUT);

    const request = requests[0];
    expect(request?.model).toBe(DRAFT_MODEL);
    expect(request?.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(request?.fallbacks).toBe("default");
    expect(request?.tools?.map((t) => ("name" in t ? t.name : ""))).toEqual([
      "list_open_shifts",
      "list_volunteers",
      "get_availability",
      "get_volunteer_commitments",
      "submit_draft",
    ]);
    expect(request?.tools?.every((t) => "strict" in t && t.strict === true)).toBe(true);
    expect(JSON.stringify(request?.messages[0])).toContain("Food drive");
  });

  it("answers a malformed submission or an unknown volunteer with an error and keeps going", async () => {
    const { create, requests } = scripted([
      reply([
        { id: "t1", name: "get_availability", input: { volunteerId: "outsider" } },
        submit([{ shiftId: "setup", volunteerId: "vol-a" }]),
      ]),
      reply([submit([{ shiftId: "setup", volunteerId: "vol-a", reason: "Free" }])]),
    ]);

    const result = await createClaudeDraftAgent(create).draft(INPUT);

    expect(result.proposed).toHaveLength(1);
    const results = toolResults(requests[1]);
    expect(results.t1?.isError).toBe(true);
    expect(results["t-submit"]?.isError).toBe(true);
  });

  it("fails on a refusal", async () => {
    const { create } = scripted([reply([], undefined, "refusal")]);

    await expect(createClaudeDraftAgent(create).draft(INPUT)).rejects.toBeInstanceOf(
      DraftAgentError,
    );
  });

  it("fails when the model ends without submitting a draft", async () => {
    const { create } = scripted([reply([], undefined, "end_turn")]);

    await expect(createClaudeDraftAgent(create).draft(INPUT)).rejects.toThrow(/without a draft/);
  });

  it("gives up after too many turns", async () => {
    const looping = Array.from({ length: 20 }, () =>
      reply([{ id: "t1", name: "list_volunteers", input: {} }]),
    );
    const { create, requests } = scripted(looping);

    await expect(createClaudeDraftAgent(create, { maxTurns: 3 }).draft(INPUT)).rejects.toThrow(
      /turns/,
    );
    expect(requests).toHaveLength(3);
  });

  it("wraps API errors", async () => {
    const create: CreateMessage = async () => {
      throw new Error("network down");
    };

    await expect(createClaudeDraftAgent(create).draft(INPUT)).rejects.toBeInstanceOf(
      DraftAgentError,
    );
  });
});

describe("Claude draft agent cost", () => {
  it("says it calls the paid API, so the service applies the cooldown", () => {
    expect(
      createClaudeDraftAgent(async () => {
        throw new Error("not called");
      }).usesApi,
    ).toBe(true);
  });
});

describe("rule-based draft agent", () => {
  it("drafts without the API and reports model rule-based with zero tokens", async () => {
    const result = await ruleBasedDraftAgent.draft(INPUT);

    expect(result.model).toBe("rule-based");
    expect(ruleBasedDraftAgent.usesApi).toBe(false);
    expect(result.inputTokens).toBe(0);
    expect(result.outputTokens).toBe(0);
    expect(result.proposed.map((p) => `${p.shiftId}:${p.volunteerId}`)).toEqual(["setup:vol-a"]);
  });
});
