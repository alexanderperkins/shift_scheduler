import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CreateOrgForm } from "@/app/orgs/_components/create-org-form";
import { OrgShell } from "@/app/orgs/_components/org-shell";
import { getCurrentUser } from "@/lib/auth/current-user";
import { CREATE_ORG_PATH } from "@/lib/routes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create an organization · Event Shift Scheduler",
};

export default async function NewOrgPage() {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(CREATE_ORG_PATH)}`);

  return (
    <OrgShell user={user} title="Create an organization">
      <CreateOrgForm />
    </OrgShell>
  );
}
