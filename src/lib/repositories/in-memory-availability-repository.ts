import type { Availability } from "@/lib/domain/availability";
import type { AvailabilityRepository } from "@/lib/repositories/availability-repository";
import type { InMemoryOptions } from "@/lib/repositories/in-memory-shift-repository";

export function createInMemoryAvailabilityRepository(
  _seed: readonly Availability[],
  _options: InMemoryOptions = {},
): AvailabilityRepository {
  throw new Error("not implemented");
}
