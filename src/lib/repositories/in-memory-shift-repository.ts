import { byStartThenId } from "@/lib/domain/conflicts";
import type { Shift } from "@/lib/domain/shift";
import { checkSignup } from "@/lib/domain/signup";
import { checkWithdraw } from "@/lib/domain/withdraw";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

function copyShift(shift: Shift): Shift {
  return { ...shift, assignedVolunteerIds: [...shift.assignedVolunteerIds] };
}

export type InMemoryOptions = {
  /** Makes ids for new rows. Tests inject a counter so ids are deterministic. */
  newId?: () => string;
  /** True when the volunteer has checked in to the shift (issue #18). Synchronous, so withdraw stays atomic. */
  hasCheckedIn?: (shiftId: string, volunteerId: string) => boolean;
};

export function createInMemoryShiftRepository(
  seed: readonly Shift[],
  { newId = () => crypto.randomUUID(), hasCheckedIn = () => false }: InMemoryOptions = {},
): ShiftRepository {
  const shifts = new Map(seed.map((shift) => [shift.id, copyShift(shift)]));

  function sorted(list: Iterable<Shift>): Shift[] {
    return [...list].map(copyShift).sort(byStartThenId);
  }

  function replace(id: string, change: (shift: Shift) => Shift): Shift {
    const current = shifts.get(id);
    if (!current) throw new Error(`Shift ${id} not found`);
    const next = change(current);
    shifts.set(id, next);
    return copyShift(next);
  }

  return {
    async listAll() {
      return sorted(shifts.values());
    },
    async listByEvent(eventId) {
      return sorted([...shifts.values()].filter((shift) => shift.eventId === eventId));
    },
    async get(id) {
      const shift = shifts.get(id);
      return shift ? copyShift(shift) : null;
    },
    async create(eventId, input) {
      const shift: Shift = {
        id: newId(),
        eventId,
        ...input,
        cancelled: false,
        assignedVolunteerIds: [],
      };
      shifts.set(shift.id, shift);
      return copyShift(shift);
    },
    async update(id, input) {
      return replace(id, (shift) => ({ ...shift, ...input }));
    },
    async setCancelled(id, cancelled) {
      return replace(id, (shift) => ({ ...shift, cancelled }));
    },
    // Check and write run with no await in between, so calls can't interleave: that is the atomic step.
    async signUp(shiftId, volunteerId, now) {
      const check = checkSignup([...shifts.values()], volunteerId, shiftId, now);
      if (check.allowed) {
        replace(shiftId, (shift) => ({
          ...shift,
          assignedVolunteerIds: [...shift.assignedVolunteerIds, volunteerId],
        }));
      }
      return check;
    },
    async withdraw(shiftId, volunteerId, now) {
      const check = checkWithdraw(
        shifts.get(shiftId) ?? null,
        volunteerId,
        now,
        hasCheckedIn(shiftId, volunteerId),
      );
      if (check.allowed) {
        replace(shiftId, (shift) => ({
          ...shift,
          assignedVolunteerIds: shift.assignedVolunteerIds.filter((id) => id !== volunteerId),
        }));
      }
      return check;
    },
  };
}
