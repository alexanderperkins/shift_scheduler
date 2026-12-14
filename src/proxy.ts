import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { signInRedirect } from "@/lib/auth/protected-paths";

/**
 * Sends signed-out visitors of protected pages to /signin. This checks sign-in only:
 * roles are enforced on the server by the pages and Server Actions (requireRole, issue #12).
 */
export const proxy = auth((request) => {
  const target = signInRedirect(
    request.nextUrl.pathname,
    request.nextUrl.search,
    Boolean(request.auth?.user),
  );
  return target ? NextResponse.redirect(new URL(target, request.nextUrl.origin)) : undefined;
});

export const config = {
  matcher: ["/organizer/:path*", "/orgs/:path*"],
};
