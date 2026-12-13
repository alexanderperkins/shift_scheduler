import type { Availability } from "@/lib/domain/availability";

/**
 * Demo availability for the in-memory repository and prisma/seed.ts. Volunteer ids match seed-shifts.ts.
 * vol-ana covers shift-setup and shift-tickets in one window; vol-ben covers shift-tickets but not
 * all of shift-info-booth; vol-eli has two touching windows that together cover shift-sorting.
 */
export const seedAvailability: readonly Availability[] = [
  {
    id: "avail-ana-fair",
    volunteerId: "vol-ana",
    start: "2026-12-05T12:00:00.000Z",
    end: "2026-12-05T18:00:00.000Z",
  },
  {
    id: "avail-ben-fair",
    volunteerId: "vol-ben",
    start: "2026-12-05T15:00:00.000Z",
    end: "2026-12-05T18:00:00.000Z",
  },
  {
    id: "avail-eli-morning",
    volunteerId: "vol-eli",
    start: "2026-12-06T13:00:00.000Z",
    end: "2026-12-06T16:00:00.000Z",
  },
  {
    id: "avail-eli-afternoon",
    volunteerId: "vol-eli",
    start: "2026-12-06T16:00:00.000Z",
    end: "2026-12-06T20:00:00.000Z",
  },
];
