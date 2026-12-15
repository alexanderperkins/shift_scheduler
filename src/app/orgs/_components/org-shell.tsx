import type { ReactNode } from "react";
import { BackLink } from "@/app/_components/back-link";
import { SiteNav } from "@/app/_components/site-nav";
import type { CurrentUser } from "@/lib/domain/permissions";
import { HOME_PATH } from "@/lib/routes";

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
      <SiteNav userName={user.name} />
      <main className="mx-auto box-border flex w-full max-w-[860px] flex-col gap-6 px-6 pt-8 pb-14">
        <div className="flex flex-col gap-3">
          <BackLink href={HOME_PATH} label="Home" />
          <h1 className="m-0 text-[30px] font-bold tracking-tight">{title}</h1>
        </div>
        {children}
      </main>
    </div>
  );
}
