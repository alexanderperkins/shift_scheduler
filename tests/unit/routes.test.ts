import { describe, expect, it } from "vitest";
import { newEventPath, organizerDashboardPath, organizerEventsPath } from "@/lib/routes";

describe("org-scoped organizer paths", () => {
  it("puts the org in the query string, encoded", () => {
    expect(organizerDashboardPath("org-draft-test")).toBe(
      "/organizer/dashboard?org=org-draft-test",
    );
    expect(organizerEventsPath("org a/b")).toBe("/organizer/events?org=org%20a%2Fb");
    expect(newEventPath("org-1")).toBe("/organizer/events/new?org=org-1");
  });

  it("keeps the dashboard's 'show all' flag with the org", () => {
    expect(organizerDashboardPath("org-1", { showAll: true })).toBe(
      "/organizer/dashboard?org=org-1&show=all",
    );
  });
});
