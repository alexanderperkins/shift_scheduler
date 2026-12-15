import type { OrgEvent } from "@/lib/domain/event";

/** The demo org. Matches `org` in prisma/seed.ts. */
export const DEMO_ORG_ID = "org-demo";

/** The demo org's name and slug, served by the in-memory org repository. Matches `org` in prisma/seed.ts. */
export const DEMO_ORG = {
  id: DEMO_ORG_ID,
  name: "Northeastern Volunteer Club",
  slug: "nu-volunteer-club",
};

/** Demo events for the in-memory repository. Ids match the `eventId`s in seed-shifts.ts and the events in prisma/seed.ts. */
export const seedEvents: readonly OrgEvent[] = [
  {
    id: "spring-fair",
    orgId: DEMO_ORG_ID,
    name: "Spring Fair",
    category: "COMMUNITY",
    address: "Centennial Common, 360 Huntington Ave, Boston, MA",
    status: "PUBLISHED",
  },
  {
    id: "food-drive",
    orgId: DEMO_ORG_ID,
    name: "Food Drive",
    category: "HEALTH",
    address: "Curry Student Center, 346 Huntington Ave, Boston, MA",
    description: "Sort and pack donated food for local pantries. Closed-toe shoes, please.",
    link: "https://example.org/food-drive",
    status: "PUBLISHED",
  },
];
