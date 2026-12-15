/** App paths that more than one page links to, kept in one place while sibling issues settle them. */

export const HOME_PATH = "/";

/** The organizer dashboard (#10). Without `?org=` it shows the user's first managed org. */
export const ORGANIZER_DASHBOARD_PATH = "/organizer/dashboard";

/** The organizer console's event list (#9). Without `?org=` it opens the user's first managed org. */
export const ORGANIZER_EVENTS_PATH = "/organizer/events";

const orgQuery = (orgId: string) => `org=${encodeURIComponent(orgId)}`;

/** One org's dashboard; `showAll` also lists past shifts. */
export function organizerDashboardPath(orgId: string, { showAll = false } = {}): string {
  return `${ORGANIZER_DASHBOARD_PATH}?${orgQuery(orgId)}${showAll ? "&show=all" : ""}`;
}

/** Opens one org's first event in the console (or its new event form). */
export function organizerEventsPath(orgId: string): string {
  return `${ORGANIZER_EVENTS_PATH}?${orgQuery(orgId)}`;
}

/** The new event form for one org. */
export function newEventPath(orgId: string): string {
  return `${ORGANIZER_EVENTS_PATH}/new?${orgQuery(orgId)}`;
}

export function organizerEventPath(eventId: string): string {
  return `/organizer/events/${encodeURIComponent(eventId)}`;
}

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

/** Published events of the volunteer's orgs, with category and name filters in the URL (#21). */
export const BROWSE_EVENTS_PATH = "/events";

/** The signed-in user's invitations and notices: where the bell links (#17). */
export const NOTIFICATIONS_PATH = "/notifications";

/** JSON `{ count }` for the bell (#17). */
export const NOTIFICATIONS_COUNT_PATH = "/api/notifications/count";

/** The signed-in volunteer's own confirmed hours as a CSV download (#18). */
export const HOURS_CSV_PATH = "/volunteer/hours.csv";
