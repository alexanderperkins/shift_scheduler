/** Where signed-in users land when there is no (safe) callback URL. */
export const DEFAULT_CALLBACK_URL = "/organizer";

/** The sign-in URL to send a signed-out visitor of a protected page to, or null to let the request through. */
export function signInRedirect(pathname: string, search: string, isSignedIn: boolean): string | null {
  void pathname;
  void search;
  void isSignedIn;
  throw new Error("not implemented");
}

/** A same-origin relative path to return to after sign-in; anything else becomes the default. */
export function safeCallbackUrl(input: unknown): string {
  void input;
  throw new Error("not implemented");
}
