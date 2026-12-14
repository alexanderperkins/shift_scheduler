/** App paths that more than one page links to, kept in one place while sibling issues settle them. */

export const HOME_PATH = "/";

/** The organizer dashboard (#10). It shows the user's first managed org. */
export const ORGANIZER_DASHBOARD_PATH = "/organizer/dashboard";

/** The organizer console's event list (#9). */
export const ORGANIZER_EVENTS_PATH = "/organizer/events";

export function organizerEventPath(eventId: string): string {
  return `/organizer/events/${encodeURIComponent(eventId)}`;
}

/** The full list of the user's shifts. Points at /shifts until My Shifts (#22) lands. */
export const MY_SHIFTS_PATH = "/shifts";

/** Where a volunteer saves availability (#13, PR #29). */
export const AVAILABILITY_PATH = "/availability";

/** The create-organization flow (#20). */
export const CREATE_ORG_PATH = "/orgs/new";

/** An org's admin page: members, roles and invite links (#20). */
export function orgAdminPath(orgId: string): string {
  return `/orgs/${encodeURIComponent(orgId)}`;
}

/** The page an invite link opens (#20). The token is URL-safe base64, but is encoded anyway. */
export function orgJoinPath(orgId: string, token: string): string {
  return `${orgAdminPath(orgId)}/join/${encodeURIComponent(token)}`;
}

/** Open shifts a volunteer can sign up for or withdraw from (#14). */
export const VOLUNTEER_SHIFTS_PATH = "/volunteer/shifts";
