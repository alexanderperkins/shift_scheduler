import { describe, expect, it } from "vitest";
import { validateEventInput, type EventInputRaw } from "@/lib/domain/event-input";

function raw(overrides: Partial<EventInputRaw> = {}): EventInputRaw {
  return {
    name: "Winter Food Drive",
    category: "COMMUNITY",
    address: "412 Riverside Ave, Springfield",
    ...overrides,
  };
}

function errorsFor(overrides: Partial<EventInputRaw>) {
  const result = validateEventInput(raw(overrides));
  if (result.ok) throw new Error("expected the input to be rejected");
  return result.errors;
}

describe("validateEventInput: valid input", () => {
  it("accepts a valid event and trims its text", () => {
    expect(
      validateEventInput(raw({ name: "  Winter Food Drive ", address: " 412 Riverside Ave " })),
    ).toEqual({
      ok: true,
      value: {
        name: "Winter Food Drive",
        category: "COMMUNITY",
        address: "412 Riverside Ave",
        description: null,
        link: null,
      },
    });
  });

  it("treats the address as optional and stores a blank one as null", () => {
    expect(validateEventInput(raw({ address: "   " }))).toMatchObject({
      ok: true,
      value: { address: null },
    });
    expect(validateEventInput({ name: "Gala", category: "FUNDRAISING" })).toMatchObject({
      ok: true,
      value: { address: null },
    });
  });

  it("accepts every category in the schema", () => {
    for (const category of [
      "COMMUNITY",
      "EDUCATION",
      "ENVIRONMENT",
      "FUNDRAISING",
      "HEALTH",
      "ARTS_CULTURE",
      "SPORTS",
      "OTHER",
    ]) {
      expect(validateEventInput(raw({ category })).ok).toBe(true);
    }
  });

  it("accepts a name of exactly 120 characters", () => {
    expect(validateEventInput(raw({ name: "x".repeat(120) })).ok).toBe(true);
  });
});

describe("validateEventInput: rejected input", () => {
  it("requires a name", () => {
    expect(errorsFor({ name: "   " })).toEqual({ name: "Event name is required." });
  });

  it("rejects a name longer than 120 characters", () => {
    expect(errorsFor({ name: "x".repeat(121) })).toEqual({
      name: "Event name must be 120 characters or fewer.",
    });
  });

  it("requires a category", () => {
    expect(errorsFor({ category: "" })).toEqual({ category: "Choose a category." });
  });

  it("rejects a category that is not in the schema", () => {
    expect(errorsFor({ category: "PARTY" })).toEqual({ category: "Choose a category." });
  });

  it("rejects an address longer than 200 characters", () => {
    expect(errorsFor({ address: "x".repeat(201) })).toEqual({
      address: "Address must be 200 characters or fewer.",
    });
  });

  it("rejects values of the wrong type", () => {
    expect(errorsFor({ name: 7, category: ["COMMUNITY"], address: {} })).toEqual({
      name: "Event name is required.",
      category: "Choose a category.",
      address: "Address must be text.",
    });
  });

  it("reports every invalid field at once", () => {
    expect(validateEventInput({})).toEqual({
      ok: false,
      errors: { name: "Event name is required.", category: "Choose a category." },
    });
  });
});

describe("validateEventInput: description and link", () => {
  it("trims an optional description and stores a blank one as null", () => {
    expect(
      validateEventInput(raw({ description: "  Bring gloves.\nWe meet at the gate.  " })),
    ).toMatchObject({
      ok: true,
      value: { description: "Bring gloves.\nWe meet at the gate." },
    });
    expect(validateEventInput(raw({ description: "   " }))).toMatchObject({
      ok: true,
      value: { description: null },
    });
  });

  it("accepts a description of exactly 2000 characters and rejects a longer one", () => {
    expect(validateEventInput(raw({ description: "x".repeat(2000) })).ok).toBe(true);
    expect(errorsFor({ description: "x".repeat(2001) }).description).toBe(
      "Description must be 2000 characters or fewer.",
    );
  });

  it("accepts an optional http or https link, trimmed, and stores a blank one as null", () => {
    expect(validateEventInput(raw({ link: " https://example.org/fair?x=1 " }))).toMatchObject({
      ok: true,
      value: { link: "https://example.org/fair?x=1" },
    });
    expect(validateEventInput(raw({ link: "http://example.org" }))).toMatchObject({
      ok: true,
      value: { link: "http://example.org" },
    });
    expect(validateEventInput(raw({ link: "" }))).toMatchObject({
      ok: true,
      value: { link: null },
    });
  });

  it.each([
    ["not a URL", "fair info"],
    ["a javascript: URL", "javascript:alert(1)"],
    ["a data: URL", "data:text/html,hi"],
    ["a mailto: URL", "mailto:a@example.org"],
    ["a URL without a scheme", "example.org/fair"],
  ])("rejects %s as the link", (_label, link) => {
    expect(errorsFor({ link }).link).toBe("Enter a link that starts with http:// or https://.");
  });

  it("rejects a link longer than 500 characters", () => {
    expect(errorsFor({ link: `https://example.org/${"a".repeat(500)}` }).link).toBe(
      "Link must be 500 characters or fewer.",
    );
  });

  it("rejects a description or link that isn't text", () => {
    const errors = errorsFor({ description: 5, link: ["https://example.org"] });
    expect(errors.description).toBe("Description must be text.");
    expect(errors.link).toBe("Link must be text.");
  });
});
