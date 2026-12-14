/** App paths that more than one page links to, kept in one place while sibling issues settle them. */

export const HOME_PATH = "/";

/** The organizer dashboard (#10). It shows the user's first managed org. */
export const ORGANIZER_DASHBOARD_PATH = "/organizer/dashboard";

export function organizerEventPath(eventId: string): string {
  return `/organizer/events/${encodeURIComponent(eventId)}`;
}

/** The full list of the user's shifts. Points at /shifts until My Shifts (#22) lands. */
export const MY_SHIFTS_PATH = "/shifts";

/** Where a volunteer saves availability (#13, PR #29). */
export const AVAILABILITY_PATH = "/availability";

/** The create-organization flow (#20). The route name is still to be agreed with its owner. */
export const CREATE_ORG_PATH = "/orgs/new";

/** Open shifts a volunteer can sign up for or withdraw from (#14). */
export const VOLUNTEER_SHIFTS_PATH = "/volunteer/shifts";
