import { describe, expect, it } from "vitest";
import { BROWSE_NAME_MAX_LENGTH, parseBrowseFilters } from "@/lib/domain/browse-filters";

describe("parseBrowseFilters (#21)", () => {
  it("means no filter when the URL has no search params", () => {
    expect(parseBrowseFilters({})).toEqual({ categories: [], name: "" });
  });

  it("reads one category or several", () => {
    expect(parseBrowseFilters({ category: "HEALTH" }).categories).toEqual(["HEALTH"]);
    expect(parseBrowseFilters({ category: ["SPORTS", "COMMUNITY"] }).categories).toEqual([
      "COMMUNITY",
      "SPORTS",
    ]);
  });

  it("ignores unknown categories and repeats, and keeps the standard category order", () => {
    expect(
      parseBrowseFilters({
        category: ["OTHER", "BOGUS", "community", "", "EDUCATION", "OTHER"],
      }).categories,
    ).toEqual(["EDUCATION", "OTHER"]);
  });

  it("trims the name", () => {
    expect(parseBrowseFilters({ q: "  Spring Fair \n" }).name).toBe("Spring Fair");
    expect(parseBrowseFilters({ q: "   " }).name).toBe("");
  });

  it("uses the first name when the URL repeats q", () => {
    expect(parseBrowseFilters({ q: [" fair ", "gala"] }).name).toBe("fair");
  });

  it(`caps the name at ${BROWSE_NAME_MAX_LENGTH} characters`, () => {
    const long = "x".repeat(BROWSE_NAME_MAX_LENGTH + 50);

    expect(parseBrowseFilters({ q: long }).name).toBe("x".repeat(BROWSE_NAME_MAX_LENGTH));
    expect(BROWSE_NAME_MAX_LENGTH).toBe(100);
  });

  it("ignores values that are not strings", () => {
    expect(parseBrowseFilters({ category: 42, q: { evil: true } })).toEqual({
      categories: [],
      name: "",
    });
  });
});
