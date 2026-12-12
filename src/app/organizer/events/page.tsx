import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { managedOrgId } from "@/lib/domain/permissions";
import { getEventRepository } from "@/lib/repositories";

export const dynamic = "force-dynamic";

/** Opens the org's first event, or the new event form when there are none. */
export default async function EventsPage() {
  const orgId = managedOrgId(await getCurrentUser());
  const [first] = orgId ? await getEventRepository().listByOrg(orgId) : [];
  redirect(first ? `/organizer/events/${first.id}` : "/organizer/events/new");
}
