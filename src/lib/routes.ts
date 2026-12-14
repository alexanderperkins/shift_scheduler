/** App paths that more than one page links to, kept in one place while sibling issues settle them. */

export const HOME_PATH = "/";

/** The organizer dashboard (#10). It shows the user's first managed org. */
export const ORGANIZER_DASHBOARD_PATH = "/organizer/dashboard";

export function organizerEventPath(eventId: string): string {
  return `/organizer/events/${encodeURIComponent(eventId)}`;
}

/** The volunteer's own upcoming and past shifts (#22). */
export const MY_SHIFTS_PATH = "/volunteer/my-shifts";

/** Where a volunteer signs up for and withdraws from shifts (#14). */
export const VOLUNTEER_SHIFTS_PATH = "/volunteer/shifts";

/** Where a volunteer saves availability (#13, PR #29). */
export const AVAILABILITY_PATH = "/availability";

/** The create-organization flow (#20). The route name is still to be agreed with its owner. */
export const CREATE_ORG_PATH = "/orgs/new";
