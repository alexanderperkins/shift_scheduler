import { describe, expect, it } from "vitest";
import type { OrgEvent } from "@/lib/domain/event";
import { buildHomeSummary, type HomeSummaryInput } from "@/lib/domain/home-summary";
import type { CurrentUser, Membership } from "@/lib/domain/permissions";
import type { Shift } from "@/lib/domain/shift";

const NOW = "2026-12-19T12:00:00.000Z";
const at = (day: number, hhmm: string) => `2026-12-${String(day).padStart(2, "0")}T${hhmm}:00.000Z`;

function user(memberships: Membership[], id = "me"): CurrentUser {
  return {
    id,
    name: "Me",
    memberships,
    orgId: memberships[0]?.orgId ?? null,
    role: memberships[0]?.role ?? null,
  };
}

function event(id: string, orgId: string, address: string | null = null): OrgEvent {
  return { id, orgId, name: `Event ${id}`, category: "OTHER", address };
}

function shift(
  id: string,
  eventId: string,
  start: string,
  end: string,
  over: Partial<Shift> = {},
): Shift {
  return {
    id,
    eventId,
    start,
    end,
    minStaff: 1,
    maxStaff: 3,
    cancelled: false,
    assignedVolunteerIds: ["someone"],
    ...over,
  };
}

function input(over: Partial<HomeSummaryInput> & Pick<HomeSummaryInput, "user">): HomeSummaryInput {
  return { events: [], shifts: [], now: NOW, hasAvailability: true, ...over };
}

describe("buildHomeSummary", () => {
  describe("organizer only", () => {
    const organizer = user([{ orgId: "org-a", role: "ORGANIZER" }]);
    const events = [event("fair", "org-a"), event("drive", "org-a"), event("past", "org-a")];
    const shifts = [
      // fair: one understaffed, one covered
      shift("f1", "fair", at(20, "09:00"), at(20, "12:00"), {
        minStaff: 2,
        assignedVolunteerIds: ["v1"],
      }),
      shift("f2", "fair", at(20, "12:00"), at(20, "15:00"), { assignedVolunteerIds: ["v2"] }),
      // drive starts earlier than fair, so it is listed first
      shift("d1", "drive", at(19, "14:00"), at(19, "16:00"), { assignedVolunteerIds: ["v3"] }),
      // past event: every shift already ended
      shift("p1", "past", at(18, "09:00"), at(18, "10:00"), { minStaff: 5 }),
    ];

    it("lists upcoming events of each managed org, soonest first", () => {
      const summary = buildHomeSummary(input({ user: organizer, events, shifts }));

      expect(summary.managedOrgs).toHaveLength(1);
      expect(summary.managedOrgs?.[0]).toMatchObject({ orgId: "org-a", role: "ORGANIZER" });
      expect(summary.managedOrgs?.[0].events.map((e) => e.id)).toEqual(["drive", "fair"]);
      expect(summary.managedOrgs?.[0].events[0].nextStart).toBe(at(19, "14:00"));
    });

    it("counts understaffed upcoming shifts per event and per org", () => {
      const summary = buildHomeSummary(input({ user: organizer, events, shifts }));
      const org = summary.managedOrgs?.[0];

      expect(org?.events.find((e) => e.id === "fair")?.understaffedCount).toBe(1);
      expect(org?.events.find((e) => e.id === "drive")?.understaffedCount).toBe(0);
      expect(org?.understaffedCount).toBe(1);
    });

    it("ignores cancelled shifts when counting and when finding upcoming events", () => {
      const onlyCancelled = [
        shift("c1", "fair", at(20, "09:00"), at(20, "12:00"), { cancelled: true, minStaff: 3 }),
      ];
      const summary = buildHomeSummary(input({ user: organizer, events, shifts: onlyCancelled }));

      expect(summary.managedOrgs?.[0].events).toEqual([]);
      expect(summary.managedOrgs?.[0].understaffedCount).toBe(0);
    });

    it("counts double-bookings that touch an event's upcoming shifts, including ones in another org", () => {
      const withConflicts = [
        shift("f1", "fair", at(20, "09:00"), at(20, "12:00"), { assignedVolunteerIds: ["ben"] }),
        shift("f2", "fair", at(20, "11:00"), at(20, "13:00"), { assignedVolunteerIds: ["ben"] }),
        shift("x1", "elsewhere", at(20, "09:30"), at(20, "10:30"), {
          assignedVolunteerIds: ["ben"],
        }),
      ];
      const summary = buildHomeSummary(
        input({
          user: organizer,
          events: [...events, event("elsewhere", "org-z")],
          shifts: withConflicts,
        }),
      );
      const org = summary.managedOrgs?.[0];

      // ben: f1×f2 and f1×x1 overlap; f2 starts after x1 ends, so that pair is fine.
      expect(org?.events.find((e) => e.id === "fair")?.conflictCount).toBe(2);
      expect(org?.conflictCount).toBe(2);
    });

    it("never lists an unmanaged org's events", () => {
      const summary = buildHomeSummary(
        input({
          user: organizer,
          events: [...events, event("gala", "org-z")],
          shifts: [...shifts, shift("g1", "gala", at(21, "09:00"), at(21, "10:00"))],
        }),
      );

      expect(summary.managedOrgs?.map((o) => o.orgId)).toEqual(["org-a"]);
      expect(summary.managedOrgs?.[0].events.map((e) => e.id)).not.toContain("gala");
    });

    it("hides the volunteer section and the availability prompt", () => {
      const summary = buildHomeSummary(
        input({ user: organizer, events, shifts, hasAvailability: false }),
      );

      expect(summary.upcomingShifts).toBeNull();
      expect(summary.showAvailabilityPrompt).toBe(false);
      expect(summary.managesAnyOrg).toBe(true);
      expect(summary.isEmpty).toBe(false);
    });

    it("treats an org admin as a manager", () => {
      const admin = user([{ orgId: "org-a", role: "ORG_ADMIN" }]);
      const summary = buildHomeSummary(input({ user: admin, events, shifts }));

      expect(summary.managedOrgs?.[0]).toMatchObject({ orgId: "org-a", role: "ORG_ADMIN" });
    });
  });

  describe("volunteer only", () => {
    const volunteer = user([{ orgId: "org-a", role: "VOLUNTEER" }], "ana");
    const events = [event("fair", "org-a", "1 Main St"), event("drive", "org-a", null)];

    it("lists the user's own upcoming shifts, soonest first, with event and address", () => {
      const shifts = [
        shift("late", "fair", at(22, "09:00"), at(22, "11:00"), { assignedVolunteerIds: ["ana"] }),
        shift("soon", "drive", at(19, "13:00"), at(19, "15:00"), {
          assignedVolunteerIds: ["ana", "ben"],
        }),
      ];
      const summary = buildHomeSummary(input({ user: volunteer, events, shifts }));

      expect(summary.managedOrgs).toBeNull();
      expect(summary.managesAnyOrg).toBe(false);
      expect(summary.upcomingShifts).toEqual([
        {
          shiftId: "soon",
          eventId: "drive",
          eventName: "Event drive",
          start: at(19, "13:00"),
          end: at(19, "15:00"),
          address: null,
        },
        {
          shiftId: "late",
          eventId: "fair",
          eventName: "Event fair",
          start: at(22, "09:00"),
          end: at(22, "11:00"),
          address: "1 Main St",
        },
      ]);
    });

    it("leaves out other volunteers' shifts, cancelled shifts and shifts that already ended", () => {
      const shifts = [
        shift("other", "fair", at(20, "09:00"), at(20, "11:00"), { assignedVolunteerIds: ["ben"] }),
        shift("gone", "fair", at(20, "09:00"), at(20, "11:00"), {
          assignedVolunteerIds: ["ana"],
          cancelled: true,
        }),
        shift("ended", "fair", at(19, "09:00"), at(19, "12:00"), { assignedVolunteerIds: ["ana"] }),
        shift("now", "fair", at(19, "11:00"), at(19, "13:00"), { assignedVolunteerIds: ["ana"] }),
      ];
      const summary = buildHomeSummary(input({ user: volunteer, events, shifts }));

      // "ended" ends exactly at NOW, so it is over; "now" is in progress and still shown.
      expect(summary.upcomingShifts?.map((s) => s.shiftId)).toEqual(["now"]);
    });

    it("leaves out shifts on events outside the user's orgs", () => {
      const shifts = [
        shift("hidden", "secret", at(20, "09:00"), at(20, "11:00"), {
          assignedVolunteerIds: ["ana"],
        }),
      ];
      const summary = buildHomeSummary(input({ user: volunteer, events, shifts }));

      expect(summary.upcomingShifts).toEqual([]);
    });

    it("leaves out shifts on another org's event even when that event is passed in", () => {
      const shifts = [
        shift("theirs", "gala", at(20, "09:00"), at(20, "11:00"), {
          assignedVolunteerIds: ["ana"],
        }),
      ];
      const summary = buildHomeSummary(
        input({ user: volunteer, events: [...events, event("gala", "org-z")], shifts }),
      );

      expect(summary.upcomingShifts).toEqual([]);
    });

    it("shows only the next few shifts", () => {
      const shifts = [20, 21, 22, 23, 24].map((day) =>
        shift(`s${day}`, "fair", at(day, "09:00"), at(day, "10:00"), {
          assignedVolunteerIds: ["ana"],
        }),
      );
      const summary = buildHomeSummary(
        input({ user: volunteer, events, shifts, upcomingLimit: 3 }),
      );

      expect(summary.upcomingShifts?.map((s) => s.shiftId)).toEqual(["s20", "s21", "s22"]);
    });

    it("prompts for availability only when none is saved", () => {
      const missing = buildHomeSummary(input({ user: volunteer, events, hasAvailability: false }));
      const saved = buildHomeSummary(input({ user: volunteer, events, hasAvailability: true }));
      const unknown = buildHomeSummary(input({ user: volunteer, events, hasAvailability: null }));

      expect(missing.showAvailabilityPrompt).toBe(true);
      expect(saved.showAvailabilityPrompt).toBe(false);
      // null: availability can't be read yet (#13), so don't nag.
      expect(unknown.showAvailabilityPrompt).toBe(false);
    });
  });

  describe("both organizer and volunteer", () => {
    it("shows both sections", () => {
      const both = user(
        [
          { orgId: "org-a", role: "ORGANIZER" },
          { orgId: "org-b", role: "VOLUNTEER" },
        ],
        "olivia",
      );
      const events = [event("fair", "org-a"), event("pantry", "org-b")];
      const shifts = [
        shift("f1", "fair", at(20, "09:00"), at(20, "12:00")),
        shift("p1", "pantry", at(21, "09:00"), at(21, "12:00"), {
          assignedVolunteerIds: ["olivia"],
        }),
      ];
      const summary = buildHomeSummary(
        input({ user: both, events, shifts, hasAvailability: false }),
      );

      expect(summary.managedOrgs?.map((o) => o.orgId)).toEqual(["org-a"]);
      expect(summary.managedOrgs?.[0].events.map((e) => e.id)).toEqual(["fair"]);
      expect(summary.upcomingShifts?.map((s) => s.shiftId)).toEqual(["p1"]);
      expect(summary.showAvailabilityPrompt).toBe(true);
    });
  });

  describe("no memberships", () => {
    it("is empty, with neither section", () => {
      const summary = buildHomeSummary(input({ user: user([]), hasAvailability: false }));

      expect(summary).toEqual({
        orgs: [],
        managedOrgs: null,
        upcomingShifts: null,
        showAvailabilityPrompt: false,
        managesAnyOrg: false,
        isEmpty: true,
      });
    });
  });

  it("does not mutate its inputs", () => {
    const volunteer = user([{ orgId: "org-a", role: "VOLUNTEER" }], "ana");
    const shifts = [
      shift("b", "fair", at(22, "09:00"), at(22, "10:00"), { assignedVolunteerIds: ["ana"] }),
      shift("a", "fair", at(20, "09:00"), at(20, "10:00"), { assignedVolunteerIds: ["ana"] }),
    ];
    const frozen = Object.freeze([...shifts]);
    buildHomeSummary(input({ user: volunteer, events: [event("fair", "org-a")], shifts: frozen }));

    expect(frozen.map((s) => s.id)).toEqual(["b", "a"]);
  });

  describe("my organizations", () => {
    it("lists every org the user belongs to with its name and role: admins, organizers, then volunteers, each by name", () => {
      const me = user([
        { orgId: "org-v", role: "VOLUNTEER" },
        { orgId: "org-o", role: "ORGANIZER" },
        { orgId: "org-a2", role: "ORG_ADMIN" },
        { orgId: "org-a1", role: "ORG_ADMIN" },
      ]);
      const summary = buildHomeSummary(
        input({
          user: me,
          orgNames: {
            "org-v": "Volunteers",
            "org-o": "Organizers",
            "org-a1": "Beta",
            "org-a2": "Alpha",
          },
        }),
      );

      expect(summary.orgs).toEqual([
        { orgId: "org-a2", name: "Alpha", role: "ORG_ADMIN" },
        { orgId: "org-a1", name: "Beta", role: "ORG_ADMIN" },
        { orgId: "org-o", name: "Organizers", role: "ORGANIZER" },
        { orgId: "org-v", name: "Volunteers", role: "VOLUNTEER" },
      ]);
    });

    it("falls back to the org id when no name is known", () => {
      const summary = buildHomeSummary(
        input({ user: user([{ orgId: "org-x", role: "VOLUNTEER" }]) }),
      );
      expect(summary.orgs).toEqual([{ orgId: "org-x", name: "org-x", role: "VOLUNTEER" }]);
    });

    it("is empty for a user in no org", () => {
      expect(buildHomeSummary(input({ user: user([]) })).orgs).toEqual([]);
    });
  });
});
