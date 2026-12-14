import type { Shift } from "@/lib/domain/shift";
import type { ShiftInput } from "@/lib/domain/shift-input";
import type { SignupCheck } from "@/lib/domain/signup";
import type { WithdrawCheck } from "@/lib/domain/withdraw";

/** Data-access boundary for shifts. In-memory for tests and no-DB runs; Prisma when DATABASE_URL is set. */
export interface ShiftRepository {
  /** All shifts, including cancelled ones, ordered by start time then id. */
  listAll(): Promise<Shift[]>;
  /** One event's shifts, including cancelled ones, ordered by start time then id. */
  listByEvent(eventId: string): Promise<Shift[]>;
  /** Shifts `volunteerId` is assigned to, including cancelled ones, ordered by start time then id. */
  listByVolunteer(volunteerId: string): Promise<Shift[]>;
  get(id: string): Promise<Shift | null>;
  /** Adds an uncancelled shift with no volunteers. `input` must already be validated. */
  create(eventId: string, input: ShiftInput): Promise<Shift>;
  /** Changes times and staffing only; volunteers and the cancelled flag are kept. */
  update(id: string, input: ShiftInput): Promise<Shift>;
  /** Cancels or restores a shift. Shifts are never deleted, so their history stays on record. */
  setCancelled(id: string, cancelled: boolean): Promise<Shift>;
  /**
   * Runs checkSignup at `now` (ISO 8601 UTC) and, only when it allows it, assigns the volunteer,
   * as one atomic step so simultaneous signups can't exceed maxStaff or double-book a volunteer.
   */
  signUp(shiftId: string, volunteerId: string, now: string): Promise<SignupCheck>;
  /** Runs checkWithdraw at `now` and, only when it allows it, removes the assignment, as one atomic step. */
  withdraw(shiftId: string, volunteerId: string, now: string): Promise<WithdrawCheck>;
}
