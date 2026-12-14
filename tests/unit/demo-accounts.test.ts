import { describe, expect, it } from "vitest";
import { DEMO_ACCOUNTS, parseDemoUserId } from "@/lib/auth/demo-accounts";

describe("demo accounts", () => {
  it("offers one account per role, plus a newcomer who belongs to no org yet", () => {
    expect(DEMO_ACCOUNTS.map(({ id, role }) => [id, role])).toEqual([
      ["user-admin", "ORG_ADMIN"],
      ["user-organizer", "ORGANIZER"],
      ["vol-ana", "VOLUNTEER"],
      ["user-newcomer", null],
    ]);
  });
});

describe("parseDemoUserId", () => {
  it.each(["user-admin", "user-organizer", "vol-ana", "user-newcomer"])(
    "accepts the demo account %s",
    (id) => {
      expect(parseDemoUserId(id)).toBe(id);
    },
  );

  it.each([
    ["an unknown id", "nobody"],
    ["a seeded user who is not a demo account", "vol-ben"],
    ["an empty string", ""],
    ["a padded id", " vol-ana"],
    ["a number", 42],
    ["null", null],
    ["undefined", undefined],
    ["an object", { id: "vol-ana" }],
  ])("rejects %s", (_label, input) => {
    expect(parseDemoUserId(input)).toBeNull();
  });
});
