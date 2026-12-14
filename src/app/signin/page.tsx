import type { Metadata } from "next";
import { signInAsDemoAction, signInWithGitHubAction } from "@/app/signin/actions";
import { isDemoLoginEnabled, isGitHubLoginEnabled } from "@/lib/auth/auth-env";
import { DEMO_ACCOUNTS } from "@/lib/auth/demo-accounts";
import { safeCallbackUrl } from "@/lib/auth/protected-paths";
import type { Role } from "@/lib/domain/permissions";

// Which buttons show depends on runtime env vars, so never prerender.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in · Event Shift Scheduler",
};

const ROLE_LABELS: Readonly<Record<Role, string>> = {
  ORG_ADMIN: "Org admin",
  ORGANIZER: "Organizer",
  VOLUNTEER: "Volunteer",
};

type SignInPageProps = { searchParams: Promise<{ callbackUrl?: string | string[] }> };

/** One-click demo sign-in for each role, plus GitHub when it is configured. */
export default async function SignInPage({ searchParams }: SignInPageProps): Promise<React.JSX.Element> {
  const callbackUrl = safeCallbackUrl((await searchParams).callbackUrl);
  const demo = isDemoLoginEnabled(process.env);
  const github = isGitHubLoginEnabled(process.env);

  return (
    <main className="flex flex-1 items-center justify-center bg-ops-bg px-4 py-12 font-sans text-sm text-ops-ink">
      <div className="w-full max-w-sm rounded-lg border border-ops-line bg-ops-card p-6">
        <h1 className="m-0 text-xl font-semibold">Sign in</h1>
        <p className="mt-1 text-ops-muted">Event Shift Scheduler</p>

        {demo && (
          <section className="mt-5">
            <h2 className="m-0 text-xs font-semibold text-ops-muted">Demo accounts</h2>
            <ul className="mt-2 flex flex-col gap-2 p-0">
              {DEMO_ACCOUNTS.map((account) => (
                <li key={account.id} className="list-none">
                  <form action={signInAsDemoAction}>
                    <input type="hidden" name="userId" value={account.id} />
                    <input type="hidden" name="callbackUrl" value={callbackUrl} />
                    <button
                      type="submit"
                      className="flex w-full items-center justify-between rounded border border-ops-line bg-ops-field px-3 py-2 text-left hover:border-ops-blue"
                    >
                      <span className="font-medium">Sign in as {account.name}</span>
                      <span className="rounded bg-ops-gry px-[7px] py-0.5 text-[11px] font-semibold text-ops-gry-ink">
                        {ROLE_LABELS[account.role]}
                      </span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        )}

        {github && (
          <form action={signInWithGitHubAction} className="mt-5">
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <button
              type="submit"
              className="w-full rounded bg-ops-ink px-3 py-2 font-medium text-ops-card hover:opacity-90"
            >
              Sign in with GitHub
            </button>
          </form>
        )}

        {!demo && !github && (
          <p className="mt-5 text-ops-muted">
            No sign-in method is set up. Set AUTH_DEMO_LOGIN or the GitHub keys.
          </p>
        )}
      </div>
    </main>
  );
}
