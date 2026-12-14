import type { AttendanceRecord } from "@/lib/domain/attendance";

/**
 * Demo attendance for the in-memory repository. Ids match seed-shifts.ts. vol-ana's hours on
 * shift-setup are confirmed; her record on shift-tickets is still waiting for an organizer, so
 * My Shifts shows both "Confirmed" and "Pending" once those shifts have ended.
 */
export const seedAttendance: readonly AttendanceRecord[] = [
  {
    id: "att-ana-setup",
    volunteerId: "vol-ana",
    shiftId: "shift-setup",
    checkIn: "2027-04-17T12:55:00.000Z",
    checkOut: "2027-04-17T15:05:00.000Z",
    confirmed: true,
  },
  {
    id: "att-ana-tickets",
    volunteerId: "vol-ana",
    shiftId: "shift-tickets",
    checkIn: "2027-04-17T15:00:00.000Z",
    checkOut: "2027-04-17T18:00:00.000Z",
    confirmed: false,
  },
];
