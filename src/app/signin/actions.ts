"use server";

/** Signs in as the demo account named in the form. */
export async function signInAsDemoAction(form: FormData): Promise<void> {
  void form;
  throw new Error("not implemented");
}

/** Starts GitHub sign-in. */
export async function signInWithGitHubAction(form: FormData): Promise<void> {
  void form;
  throw new Error("not implemented");
}

/** Signs out and returns to the sign-in page. */
export async function signOutAction(): Promise<void> {
  throw new Error("not implemented");
}
