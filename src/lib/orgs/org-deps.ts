import type { CurrentUser } from "@/lib/domain/permissions";
import { newInviteToken } from "@/lib/orgs/invite-token";
import type { OrgDeps } from "@/lib/orgs/org-service";
import { getOrgRepository } from "@/lib/repositories";

/** The org service's dependencies for a request: the app's repository, the real clock and random tokens. */
export function orgDeps(user: CurrentUser | null): OrgDeps {
  return { user, orgs: getOrgRepository(), now: () => new Date(), newToken: newInviteToken };
}
