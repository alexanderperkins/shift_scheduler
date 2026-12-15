import type { AttendanceRecord } from "@/lib/domain/attendance";

/**
 * Demo attendance for the in-memory repository. Ids match seed-shifts.ts. Once those shifts have ended,
 * vol-ana's ended shifts show "Confirmed" (shift-setup) and "Pending" (shift-tickets). vol-ben's confirmed
 * record on shift-tickets, a shift vol-ana is also on, lets tests check that one volunteer's attendance
 * never sets another's badge; his shift-info-booth has no record, so it shows "Not checked in".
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
  {
    id: "att-ben-tickets",
    volunteerId: "vol-ben",
    shiftId: "shift-tickets",
    checkIn: "2027-04-17T15:00:00.000Z",
    checkOut: "2027-04-17T18:00:00.000Z",
    confirmed: true,
  },
];
