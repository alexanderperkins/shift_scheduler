import type { Availability } from "@/lib/domain/availability";
import type { AvailabilityRepository } from "@/lib/repositories/availability-repository";
import type { InMemoryOptions } from "@/lib/repositories/in-memory-shift-repository";

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function byVolunteerStartThenId(a: Availability, b: Availability): number {
  return (
    compareStrings(a.volunteerId, b.volunteerId) ||
    Date.parse(a.start) - Date.parse(b.start) ||
    compareStrings(a.id, b.id)
  );
}

export function createInMemoryAvailabilityRepository(
  seed: readonly Availability[],
  { newId = () => crypto.randomUUID() }: InMemoryOptions = {},
): AvailabilityRepository {
  const windows = new Map(seed.map((window) => [window.id, { ...window }]));

  function sorted(list: Iterable<Availability>): Availability[] {
    return [...list].map((window) => ({ ...window })).sort(byVolunteerStartThenId);
  }

  function ownedBy(volunteerId: string, id: string): boolean {
    return windows.get(id)?.volunteerId === volunteerId;
  }

  return {
    async listByVolunteer(volunteerId) {
      return sorted([...windows.values()].filter((w) => w.volunteerId === volunteerId));
    },
    async listByVolunteers(volunteerIds) {
      const wanted = new Set(volunteerIds);
      return sorted([...windows.values()].filter((w) => wanted.has(w.volunteerId)));
    },
    async add(window, absorbedIds) {
      for (const id of absorbedIds) {
        if (ownedBy(window.volunteerId, id)) windows.delete(id);
      }
      const added: Availability = { id: newId(), ...window };
      windows.set(added.id, added);
      return { ...added };
    },
    async remove(volunteerId, id) {
      return ownedBy(volunteerId, id) && windows.delete(id);
    },
  };
}
