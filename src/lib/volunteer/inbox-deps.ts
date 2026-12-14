import { getCurrentUser } from "@/lib/auth/current-user";
import {
  getEventRepository,
  getInvitationRepository,
  getOrgRepository,
  getShiftRepository,
} from "@/lib/repositories";
import type { InboxDeps } from "@/lib/volunteer/inbox-service";

/** The app's inbox dependencies, for the current request's signed-in user. */
export async function inboxDeps(): Promise<InboxDeps> {
  return {
    user: await getCurrentUser(),
    events: getEventRepository(),
    shifts: getShiftRepository(),
    invitations: getInvitationRepository(),
    orgs: getOrgRepository(),
    now: () => new Date(),
  };
}
