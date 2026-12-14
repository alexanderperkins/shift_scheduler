import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Auth.js itself can't load under Vitest; the page and actions only need signIn and signOut.
const signIn = vi.fn();
const signOut = vi.fn();
vi.mock("@/lib/auth/auth", () => ({ signIn, signOut }));

const { default: SignInPage } = await import("@/app/signin/page");
const { signInAsDemoAction, signInWithGitHubAction, signOutAction } =
  await import("@/app/signin/actions");

beforeEach(() => {
  vi.stubEnv("AUTH_DEMO_LOGIN", "true");
  vi.stubEnv("AUTH_GITHUB_ID", "");
  vi.stubEnv("AUTH_GITHUB_SECRET", "");
  vi.stubEnv("DATABASE_URL", "");
  signIn.mockReset();
  signOut.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

async function render(searchParams: { callbackUrl?: string | string[] } = {}): Promise<string> {
  return renderToStaticMarkup(await SignInPage({ searchParams: Promise.resolve(searchParams) }));
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("sign-in page", () => {
  it("offers one-click sign-in as each demo user, labelled with their role", async () => {
    const html = await render();

    for (const [id, name, label] of [
      ["user-admin", "Avery Admin", "Org admin"],
      ["user-organizer", "Olivia Organizer", "Organizer"],
      ["vol-ana", "Ana", "Volunteer"],
      ["user-newcomer", "Nora Newcomer", "No org yet"],
    ]) {
      expect(html).toContain(`name="userId" value="${id}"`);
      expect(html).toContain(name);
      expect(html).toContain(label);
    }
  });

  it("carries a same-origin callback url into the forms, and replaces an off-site one", async () => {
    expect(await render({ callbackUrl: "/organizer/events/x" })).toContain(
      'name="callbackUrl" value="/organizer/events/x"',
    );

    const offSite = await render({ callbackUrl: "https://evil.example" });
    expect(offSite).toContain('name="callbackUrl" value="/"');
    expect(offSite).not.toContain("evil.example");
  });

  it("hides the demo buttons when demo login is off", async () => {
    vi.stubEnv("AUTH_DEMO_LOGIN", "");

    const html = await render();

    expect(html).not.toContain('name="userId"');
    expect(html).toContain("No sign-in method is set up");
  });

  it("shows GitHub sign-in only when GitHub and a database are set up", async () => {
    expect(await render()).not.toContain("Sign in with GitHub");

    vi.stubEnv("AUTH_GITHUB_ID", "github-client-id");
    vi.stubEnv("AUTH_GITHUB_SECRET", "github-client-value");
    vi.stubEnv("DATABASE_URL", "postgres://localhost/app");

    expect(await render()).toContain("Sign in with GitHub");
  });
});

describe("sign-in actions", () => {
  it("signs in as the chosen demo user and returns to the callback url", async () => {
    await signInAsDemoAction(form({ userId: "vol-ana", callbackUrl: "/organizer/events/x" }));

    expect(signIn).toHaveBeenCalledWith("demo", {
      userId: "vol-ana",
      redirectTo: "/organizer/events/x",
    });
  });

  it("never redirects off-site after sign-in", async () => {
    await signInAsDemoAction(form({ userId: "vol-ana", callbackUrl: "//evil.example" }));

    expect(signIn).toHaveBeenCalledWith("demo", { userId: "vol-ana", redirectTo: "/" });
  });

  it("starts GitHub sign-in with a safe callback url", async () => {
    await signInWithGitHubAction(form({ callbackUrl: "https://evil.example" }));

    expect(signIn).toHaveBeenCalledWith("github", { redirectTo: "/" });
  });

  it("signs out back to the sign-in page", async () => {
    await signOutAction();

    expect(signOut).toHaveBeenCalledWith({ redirectTo: "/signin" });
  });
});
