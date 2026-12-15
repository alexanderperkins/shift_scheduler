import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { pickManagedOrgId } from "@/lib/domain/permissions";
import { getEventRepository } from "@/lib/repositories";
import { newEventPath, organizerEventPath } from "@/lib/routes";

export const dynamic = "force-dynamic";

type EventsPageProps = {
  /** `?org=<id>`: the org to open. Without it, the user's first managed org. */
  searchParams: Promise<{ org?: string | string[] }>;
};

/** Opens the org's first event, or its new event form when there are none. */
export default async function EventsPage({ searchParams }: EventsPageProps) {
  const [query, user] = await Promise.all([searchParams, getCurrentUser()]);
  const orgId = pickManagedOrgId(user, query.org);
  // No org the user manages: the new event page shows "no access".
  if (!orgId) redirect("/organizer/events/new");
  const [first] = await getEventRepository().listByOrg(orgId);
  redirect(first ? organizerEventPath(first.id) : newEventPath(orgId));
}
