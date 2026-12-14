import { describe, expect, it } from "vitest";
import { jwtCallback, sessionCallback } from "@/lib/auth/callbacks";

const expires = "2026-12-14T00:00:00.000Z";

describe("jwtCallback", () => {
  it("keeps only the user's id and name in the token on sign-in", () => {
    const token = jwtCallback({
      token: {
        name: "Olivia Organizer",
        email: "organizer@example.com",
        picture: "p.png",
        sub: "x",
      },
      user: { id: "user-organizer", name: "Olivia Organizer", email: "organizer@example.com" },
    });

    expect(token).toEqual({ sub: "user-organizer", name: "Olivia Organizer" });
  });

  it("returns the existing token unchanged on later requests", () => {
    const token = { sub: "user-organizer", name: "Olivia Organizer", iat: 1, exp: 2 };

    expect(jwtCallback({ token })).toBe(token);
  });
});

describe("sessionCallback", () => {
  it("exposes only the user's id and name, never email, image or roles", () => {
    const session = sessionCallback({
      session: {
        expires,
        user: { name: "Olivia", email: "organizer@example.com", image: "p.png" },
      },
      token: {
        sub: "user-organizer",
        name: "Olivia Organizer",
        email: "organizer@example.com",
        role: "ORGANIZER",
      },
    });

    expect(session).toEqual({ expires, user: { id: "user-organizer", name: "Olivia Organizer" } });
  });

  it("leaves the session without a user when the token has no subject", () => {
    expect(sessionCallback({ session: { expires }, token: { name: "Nobody" } })).toEqual({
      expires,
    });
  });
});
