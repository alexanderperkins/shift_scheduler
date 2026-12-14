import { planAddWindow, type Availability } from "@/lib/domain/availability";
import {
  validateAvailabilityInput,
  type AvailabilityInputErrors,
  type AvailabilityInputRaw,
} from "@/lib/domain/availability-input";
import { canManageEvents, type CurrentUser } from "@/lib/domain/permissions";
import type { AvailabilityRepository } from "@/lib/repositories/availability-repository";
import type { UserRepository } from "@/lib/repositories/user-repository";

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

/** For reading one org's availability: also needs to know who volunteers in that org. */
export type OrgAvailabilityDeps = AvailabilityDeps & {
  readonly users: Pick<UserRepository, "listVolunteerIds">;
};

export type OrgAvailabilityResult =
  | { readonly status: "ok"; readonly windows: readonly Availability[] }
  | { readonly status: "forbidden" };

export type RemoveAvailabilityResult =
  | { readonly status: "removed" }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

const FORBIDDEN = { status: "forbidden" } as const;

/**
 * The person every call acts for: always the signed-in user, never an id from the browser, so
 * anyone can only read or change their own windows. Any signed-in user may, whether or not they
 * belong to an org: availability is the person's, not an org's. Null when signed out.
 */
function volunteerId(deps: AvailabilityDeps): string | null {
  return deps.user?.id ?? null;
}

function toMyWindow({ id, start, end }: Availability): MyWindow {
  return { id, start, end };
}

/** The signed-in volunteer's own windows, ordered by start. */
export async function listMyAvailability(deps: AvailabilityDeps): Promise<ListAvailabilityResult> {
  const me = volunteerId(deps);
  if (me === null) return FORBIDDEN;
  const windows = await deps.availability.listByVolunteer(me);
  return { status: "ok", windows: windows.map(toMyWindow) };
}

/**
 * Adds a window for the signed-in volunteer, merging it with any of theirs it overlaps or touches.
 * Sign-in is checked before the input, so signed-out visitors see no field errors.
 */
export async function addAvailability(
  deps: AvailabilityDeps,
  raw: AvailabilityInputRaw,
): Promise<AddAvailabilityResult> {
  const me = volunteerId(deps);
  if (me === null) return FORBIDDEN;
  const input = validateAvailabilityInput(raw);
  if (!input.ok) return { status: "invalid", errors: input.errors };

  const existing = await deps.availability.listByVolunteer(me);
  const plan = planAddWindow(existing, { volunteerId: me, ...input.value });
  const saved = await deps.availability.add(plan.window, plan.absorbedIds);
  return { status: "saved", id: saved.id, mergedCount: plan.absorbedIds.length };
}

/** Removes one of the signed-in volunteer's own windows. Another volunteer's id is "not-found". */
export async function removeAvailability(
  deps: AvailabilityDeps,
  id: unknown,
): Promise<RemoveAvailabilityResult> {
  const me = volunteerId(deps);
  if (me === null) return FORBIDDEN;
  if (typeof id !== "string") return { status: "not-found" };
  return (await deps.availability.remove(me, id)) ? { status: "removed" } : { status: "not-found" };
}

/**
 * The availability of `orgId`'s volunteers, for that org's organizers and admins (and the AI draft, #16).
 * A volunteer keeps one set of windows across all their orgs, but an org only ever sees the windows
 * of its own volunteers: nobody else's are loaded.
 */
export async function listOrgAvailability(
  deps: OrgAvailabilityDeps,
  orgId: string,
): Promise<OrgAvailabilityResult> {
  if (!canManageEvents(deps.user, orgId)) return FORBIDDEN;
  const volunteerIds = await deps.users.listVolunteerIds(orgId);
  return { status: "ok", windows: await deps.availability.listByVolunteers(volunteerIds) };
}
