"use server";

import { signIn, signOut } from "@/lib/auth/auth";
import { safeCallbackUrl } from "@/lib/auth/protected-paths";

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

/** Signs in as the demo account named in the form. The id is checked in `authorizeDemo`, on the server. */
export async function signInAsDemoAction(form: FormData): Promise<void> {
  await signIn("demo", {
    userId: field(form, "userId"),
    redirectTo: safeCallbackUrl(field(form, "callbackUrl")),
  });
}

/** Starts GitHub sign-in. */
export async function signInWithGitHubAction(form: FormData): Promise<void> {
  await signIn("github", { redirectTo: safeCallbackUrl(field(form, "callbackUrl")) });
}

/** Signs out and returns to the sign-in page. */
export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/signin" });
}
