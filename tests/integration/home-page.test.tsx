import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";

describe("home page", () => {
  it("links organizers to the shift list", () => {
    const html = renderToStaticMarkup(<Home />);

    expect(html).toMatch(/<a[^>]*href="\/shifts"[^>]*>View shifts<\/a>/);
  });
});

describe("home page volunteer link", () => {
  it("links volunteers to the shifts they can sign up for", () => {
    const html = renderToStaticMarkup(<Home />);

    expect(html).toMatch(/<a[^>]*href="\/volunteer\/shifts"[^>]*>Volunteer shifts<\/a>/);
  });
});
