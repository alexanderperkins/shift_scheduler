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
      value: { name: "Winter Food Drive", category: "COMMUNITY", address: "412 Riverside Ave" },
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
