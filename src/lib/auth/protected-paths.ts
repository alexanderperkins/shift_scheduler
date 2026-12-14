/** Where signed-in users land when there is no (safe) callback URL. */
export const DEFAULT_CALLBACK_URL = "/organizer";

/** Pages that need a signed-in user. The proxy only checks sign-in; roles are checked on the server. */
const PROTECTED_PREFIXES = ["/organizer"];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** The sign-in URL to send a signed-out visitor of a protected page to, or null to let the request through. */
export function signInRedirect(
  pathname: string,
  search: string,
  isSignedIn: boolean,
): string | null {
  if (isSignedIn || !isProtected(pathname)) return null;
  return `/signin?callbackUrl=${encodeURIComponent(pathname + search)}`;
}

/** A same-origin relative path to return to after sign-in; anything else becomes the default. */
export function safeCallbackUrl(input: unknown): string {
  if (typeof input !== "string" || !input.startsWith("/")) return DEFAULT_CALLBACK_URL;
  // "//host" and "/\host" are protocol-relative URLs in browsers, so they leave the site.
  if (input.startsWith("//") || input.startsWith("/\\")) return DEFAULT_CALLBACK_URL;
  return input;
}
