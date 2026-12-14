import type { ReactNode } from "react";
import { SiteNav } from "@/app/_components/site-nav";
import { managedOrgId, type CurrentUser } from "@/lib/domain/permissions";

/** The signed-in top bar and a narrow page column with a title, for the org pages. */
export function OrgShell({
  user,
  title,
  children,
}: {
  user: CurrentUser;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-1 flex-col bg-[#f6f6f3] font-sans text-[#1a1a1a]">
      <SiteNav userName={user.name} managesAnyOrg={managedOrgId(user) !== null} />
      <main className="mx-auto box-border flex w-full max-w-[860px] flex-col gap-6 px-6 pt-8 pb-14">
        <h1 className="m-0 text-[30px] font-bold tracking-tight">{title}</h1>
        {children}
      </main>
    </div>
  );
}
