import type { Role } from "@/lib/domain/permissions";

/** How each role is shown in the UI. */
export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  ORG_ADMIN: "Org admin",
  ORGANIZER: "Organizer",
  VOLUNTEER: "Volunteer",
};
