import { describe, expect, it } from "vitest";
import type { AvailabilityWindow } from "@/lib/domain/availability";
import {
  isDraftRejectionReason,
  validateDraft,
  type DraftValidationInput,
  type ProposedAssignment,
} from "@/lib/domain/draft";
import type { Shift } from "@/lib/domain/shift";

const DAY = "2026-12-05";
const EVENT = "evt-1";

const at = (hhmm: string) => `${DAY}T${hhmm}:00.000Z`;

function makeShift(
  id: string,
  start: string,
  end: string,
  volunteerIds: readonly string[] = [],
  overrides: Partial<Shift> = {},
): Shift {
  return {
    id,
    eventId: EVENT,
    start: at(start),
    end: at(end),
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: volunteerIds,
    ...overrides,
  };
}

function window(volunteerId: string, start: string, end: string): AvailabilityWindow {
  return { volunteerId, start: at(start), end: at(end) };
}

function propose(
  shiftId: string,
  volunteerId: string,
  reason = `${volunteerId} fits ${shiftId}`,
): ProposedAssignment {
  return { shiftId, volunteerId, reason };
}

/** Everyone is free all day unless a test says otherwise. */
const ALL_DAY: readonly AvailabilityWindow[] = ["vol-a", "vol-b", "vol-c", "vol-d"].map((v) =>
  window(v, "00:00", "23:59"),
);

const VOLUNTEERS = ["vol-a", "vol-b", "vol-c", "vol-d", "vol-z"];
const BEFORE_THE_DAY = "2026-12-01T00:00:00.000Z";

function run(overrides: Partial<DraftValidationInput>) {
  return validateDraft({
    eventId: EVENT,
    shifts: [],
    availability: ALL_DAY,
    volunteerIds: VOLUNTEERS,
    proposed: [],
    now: BEFORE_THE_DAY,
    ...overrides,
  });
}

describe("validateDraft: valid drafts", () => {
  it("accepts every assignment of a valid draft and keeps the reasons", () => {
    const shifts = [makeShift("setup", "09:00", "11:00"), makeShift("tickets", "11:00", "13:00")];
    const proposed = [
      propose("setup", "vol-a", "Free all morning"),
      propose("tickets", "vol-b", "Asked for tickets"),
    ];

    expect(run({ shifts, proposed })).toEqual({ accepted: proposed, rejected: [] });
  });

  it("accepts an empty draft", () => {
    expect(run({ shifts: [makeShift("setup", "09:00", "11:00")] })).toEqual({
      accepted: [],
      rejected: [],
    });
  });

  it("accepts one volunteer on back-to-back shifts", () => {
    const shifts = [makeShift("setup", "09:00", "11:00"), makeShift("tickets", "11:00", "13:00")];
    const proposed = [propose("setup", "vol-a"), propose("tickets", "vol-a")];

    expect(run({ shifts, proposed }).rejected).toEqual([]);
  });

  it("accepts a shift covered by two touching availability windows", () => {
    const shifts = [makeShift("setup", "09:00", "11:00")];
    const availability = [window("vol-a", "08:00", "10:00"), window("vol-a", "10:00", "12:00")];

    expect(run({ shifts, availability, proposed: [propose("setup", "vol-a")] }).rejected).toEqual(
      [],
    );
  });

  it("does not change its inputs", () => {
    const shifts = [makeShift("setup", "09:00", "11:00", ["vol-c"])];
    const proposed = [propose("setup", "vol-a")];
    const before = structuredClone({ shifts, proposed });

    run({ shifts, proposed });

    expect({ shifts, proposed }).toEqual(before);
  });
});

describe("validateDraft: overlapping assignments", () => {
  it("rejects an assignment that overlaps a shift the volunteer already has, in any event", () => {
    const shifts = [
      makeShift("tickets", "10:00", "12:00"),
      makeShift("other-event", "11:00", "13:00", ["vol-a"], { eventId: "evt-2" }),
    ];
    const proposal = propose("tickets", "vol-a");

    expect(run({ shifts, proposed: [proposal] })).toEqual({
      accepted: [],
      rejected: [{ ...proposal, rejection: "overlap", conflictingShiftIds: ["other-event"] }],
    });
  });

  it("rejects the later of two proposals that overlap each other for the same volunteer", () => {
    const shifts = [makeShift("setup", "09:00", "11:00"), makeShift("booth", "10:59", "12:00")];
    const first = propose("setup", "vol-a");
    const second = propose("booth", "vol-a");

    expect(run({ shifts, proposed: [first, second] })).toEqual({
      accepted: [first],
      rejected: [{ ...second, rejection: "overlap", conflictingShiftIds: ["setup"] }],
    });
  });

  it("rejects an assignment that overlaps a shift the volunteer already has by one minute", () => {
    const shifts = [
      makeShift("tickets", "10:00", "12:00"),
      makeShift("cleanup", "11:59", "13:00", ["vol-a"]),
    ];
    const proposal = propose("tickets", "vol-a");

    expect(run({ shifts, proposed: [proposal] }).rejected).toEqual([
      { ...proposal, rejection: "overlap", conflictingShiftIds: ["cleanup"] },
    ]);
  });

  it("rejects an assignment to a shift that lies fully inside one the volunteer already has", () => {
    const shifts = [
      makeShift("briefing", "10:30", "11:00"),
      makeShift("all-day", "09:00", "17:00", ["vol-a"]),
    ];
    const proposal = propose("briefing", "vol-a");

    expect(run({ shifts, proposed: [proposal] }).rejected).toEqual([
      { ...proposal, rejection: "overlap", conflictingShiftIds: ["all-day"] },
    ]);
  });

  it("ignores overlaps with cancelled shifts", () => {
    const shifts = [
      makeShift("tickets", "10:00", "12:00"),
      makeShift("old", "10:00", "12:00", ["vol-a"], { cancelled: true }),
    ];

    expect(run({ shifts, proposed: [propose("tickets", "vol-a")] }).rejected).toEqual([]);
  });
});

describe("validateDraft: availability", () => {
  it("rejects a volunteer with no availability", () => {
    const shifts = [makeShift("setup", "09:00", "11:00")];
    const proposal = propose("setup", "vol-z");

    expect(run({ shifts, proposed: [proposal] })).toEqual({
      accepted: [],
      rejected: [{ ...proposal, rejection: "not-available" }],
    });
  });

  it("rejects a shift the volunteer's window only partly covers", () => {
    const shifts = [makeShift("setup", "09:00", "11:00")];
    const availability = [window("vol-a", "09:00", "10:59")];
    const proposal = propose("setup", "vol-a");

    expect(run({ shifts, availability, proposed: [proposal] }).rejected).toEqual([
      { ...proposal, rejection: "not-available" },
    ]);
  });

  it("does not use another volunteer's availability", () => {
    const shifts = [makeShift("setup", "09:00", "11:00")];
    const availability = [window("vol-b", "00:00", "23:59")];

    expect(
      run({ shifts, availability, proposed: [propose("setup", "vol-a")] }).rejected,
    ).toHaveLength(1);
  });
});

describe("validateDraft: staffing limits", () => {
  it("rejects an assignment to a shift that is already at maxStaff", () => {
    const shifts = [makeShift("setup", "09:00", "11:00", ["vol-b", "vol-c"], { maxStaff: 2 })];
    const proposal = propose("setup", "vol-a");

    expect(run({ shifts, proposed: [proposal] }).rejected).toEqual([
      { ...proposal, rejection: "shift-full" },
    ]);
  });

  it("counts earlier accepted proposals toward maxStaff", () => {
    const shifts = [makeShift("setup", "09:00", "11:00", ["vol-c"], { maxStaff: 2 })];
    const proposed = [propose("setup", "vol-a"), propose("setup", "vol-b")];

    expect(run({ shifts, proposed })).toEqual({
      accepted: [proposed[0]],
      rejected: [{ ...proposed[1], rejection: "shift-full" }],
    });
  });

  it("rejects a volunteer who is already on the shift, or proposed for it twice", () => {
    const shifts = [makeShift("setup", "09:00", "11:00", ["vol-b"])];
    const proposed = [
      propose("setup", "vol-b"),
      propose("setup", "vol-a"),
      propose("setup", "vol-a"),
    ];

    expect(run({ shifts, proposed }).rejected).toEqual([
      { ...proposed[0], rejection: "already-assigned" },
      { ...proposed[2], rejection: "already-assigned" },
    ]);
  });
});

describe("validateDraft: cancelled and unknown shifts", () => {
  it("rejects an assignment to a cancelled shift", () => {
    const shifts = [makeShift("setup", "09:00", "11:00", [], { cancelled: true })];
    const proposal = propose("setup", "vol-a");

    expect(run({ shifts, proposed: [proposal] }).rejected).toEqual([
      { ...proposal, rejection: "shift-cancelled" },
    ]);
  });

  it("rejects a shift that does not exist", () => {
    const proposal = propose("made-up", "vol-a");

    expect(
      run({ shifts: [makeShift("setup", "09:00", "11:00")], proposed: [proposal] }).rejected,
    ).toEqual([{ ...proposal, rejection: "unknown-shift" }]);
  });

  it("rejects a shift from another event as unknown", () => {
    const shifts = [makeShift("elsewhere", "09:00", "11:00", [], { eventId: "evt-2" })];
    const proposal = propose("elsewhere", "vol-a");

    expect(run({ shifts, proposed: [proposal] }).rejected).toEqual([
      { ...proposal, rejection: "unknown-shift" },
    ]);
  });

  it("reports a cancelled shift as cancelled even when the volunteer is not available", () => {
    const shifts = [makeShift("setup", "09:00", "11:00", [], { cancelled: true })];

    expect(
      run({ shifts, availability: [], proposed: [propose("setup", "vol-a")] }).rejected[0]
        ?.rejection,
    ).toBe("shift-cancelled");
  });
});

describe("validateDraft: only adds people to shifts that have not started", () => {
  it("rejects a shift that has already started", () => {
    const shifts = [makeShift("setup", "09:00", "11:00")];
    const proposal = propose("setup", "vol-a");

    expect(run({ shifts, proposed: [proposal], now: at("09:00") }).rejected).toEqual([
      { ...proposal, rejection: "shift-started" },
    ]);
  });

  it("accepts a shift that starts a minute from now", () => {
    const shifts = [makeShift("setup", "09:00", "11:00")];

    expect(
      run({ shifts, proposed: [propose("setup", "vol-a")], now: at("08:59") }).rejected,
    ).toEqual([]);
  });

  it("keeps the people already on a shift and only adds to its open spots", () => {
    const shifts = [makeShift("setup", "09:00", "11:00", ["vol-c"], { maxStaff: 2 })];
    const proposed = [propose("setup", "vol-a")];

    expect(run({ shifts, proposed })).toEqual({ accepted: proposed, rejected: [] });
  });
});

describe("validateDraft: org membership", () => {
  it("rejects someone who is not a volunteer of the event's org, even when they are free", () => {
    const shifts = [makeShift("setup", "09:00", "11:00")];
    const availability = [...ALL_DAY, window("outsider", "00:00", "23:59")];
    const proposal = propose("setup", "outsider");

    expect(run({ shifts, availability, proposed: [proposal] }).rejected).toEqual([
      { ...proposal, rejection: "not-volunteer" },
    ]);
  });
});

describe("isDraftRejectionReason", () => {
  it("accepts every reason a draft check can give", () => {
    for (const reason of [
      "unknown-shift",
      "shift-cancelled",
      "shift-started",
      "already-assigned",
      "shift-full",
      "overlap",
      "not-volunteer",
      "not-available",
      "already-invited",
    ]) {
      expect(isDraftRejectionReason(reason)).toBe(true);
    }
  });

  it("rejects anything else", () => {
    expect(isDraftRejectionReason("made-up")).toBe(false);
    expect(isDraftRejectionReason("")).toBe(false);
  });
});
