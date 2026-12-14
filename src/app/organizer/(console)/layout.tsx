import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteNav } from "@/app/_components/site-nav";
import { getCurrentUser } from "@/lib/auth/current-user";

// The signed-in user comes from the request, so never prerender.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manage events · Event Shift Scheduler",
};

/**
 * The events console shell, in the home page's light style: the site nav on top, then the page. Each
 * page checks the role and wraps itself in ConsoleFrame for the org it shows (the open event's org,
 * or `?org=`), so a user who manages several orgs sees the right org's events. `home-theme`
 * (globals.css) points the ops components' colors at the home palette.
 */
export default async function OrganizerLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  return (
    <div className="home-theme flex min-h-screen flex-1 flex-col bg-[#f6f6f3] font-sans text-sm text-[#1a1a1a]">
      {user && <SiteNav userName={user.name} />}
      <div className="mx-auto box-border w-full max-w-[1200px] px-6 pt-6 pb-14">{children}</div>
    </div>
  );
}
