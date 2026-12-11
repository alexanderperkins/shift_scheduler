/** One check-in/check-out for a volunteer on a shift. Times are ISO 8601 UTC; `checkOut` is null while still on shift. */
export type AttendanceRecord = {
  readonly id: string;
  readonly volunteerId: string;
  readonly shiftId: string;
  readonly checkIn: string;
  readonly checkOut: string | null;
  readonly confirmed: boolean;
};
