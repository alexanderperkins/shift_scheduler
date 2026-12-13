import type {
  AvailabilityInputErrors,
  AvailabilityInputRaw,
} from "@/lib/domain/availability-input";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { AvailabilityRepository } from "@/lib/repositories/availability-repository";

/** Everything the availability calls need, injected so tests can pass an in-memory repository. */
export type AvailabilityDeps = {
  readonly user: CurrentUser | null;
  readonly availability: AvailabilityRepository;
};

/** One of the signed-in volunteer's windows: only the fields the page shows. */
export type MyWindow = { readonly id: string; readonly start: string; readonly end: string };

export type ListAvailabilityResult =
  | { readonly status: "ok"; readonly windows: readonly MyWindow[] }
  | { readonly status: "forbidden" };

/** Anything but "saved" means nothing was written. `mergedCount` is how many stored windows were merged in. */
export type AddAvailabilityResult =
  | { readonly status: "saved"; readonly id: string; readonly mergedCount: number }
  | { readonly status: "invalid"; readonly errors: AvailabilityInputErrors }
  | { readonly status: "forbidden" };

export type RemoveAvailabilityResult =
  | { readonly status: "removed" }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

/** The signed-in volunteer's own windows, ordered by start. */
export async function listMyAvailability(_deps: AvailabilityDeps): Promise<ListAvailabilityResult> {
  throw new Error("not implemented");
}

/** Adds a window for the signed-in volunteer, merging it with any of theirs it overlaps or touches. */
export async function addAvailability(
  _deps: AvailabilityDeps,
  _raw: AvailabilityInputRaw,
): Promise<AddAvailabilityResult> {
  throw new Error("not implemented");
}

/** Removes one of the signed-in volunteer's own windows. Another volunteer's id is "not-found". */
export async function removeAvailability(
  _deps: AvailabilityDeps,
  _id: unknown,
): Promise<RemoveAvailabilityResult> {
  throw new Error("not implemented");
}
