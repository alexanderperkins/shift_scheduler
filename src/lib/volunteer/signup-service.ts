import { canVolunteerIn, type CurrentUser } from "@/lib/domain/permissions";
import type { SignupBlockReason } from "@/lib/domain/signup";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

/** Everything the volunteer mutations need, injected so tests can pass in-memory repositories and a fixed clock. */
export type VolunteerDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly now: () => Date;
};

/** The outcome of a sign-up. Anything but "signed-up" means nothing was written. */
export type SignupResult =
  | { readonly status: "signed-up"; readonly shiftId: string }
  | {
      readonly status: "blocked";
      readonly reason: Exclude<SignupBlockReason, "overlap" | "unknown-shift">;
    }
  | {
      readonly status: "blocked";
      readonly reason: "overlap";
      readonly conflictingShiftIds: readonly string[];
    }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

/** The outcome of a withdrawal. Anything but "withdrawn" means nothing was written. */
export type WithdrawResult =
  | { readonly status: "withdrawn"; readonly shiftId: string }
  | { readonly status: "blocked"; readonly reason: "not-assigned" | "shift-started" | "checked-in" }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

const FORBIDDEN = { status: "forbidden" } as const;
const NOT_FOUND = { status: "not-found" } as const;

type Authorized = { readonly shiftId: string; readonly volunteerId: string };

/**
 * Validates the untrusted shift id, then checks on the server that the current user is a volunteer of the
 * org that owns the shift's event. The org comes from the stored event, never from the client, and the
 * volunteer is always the current user. A shift's event and an event's org never change, so the check
 * can't go stale before the write.
 */
async function authorize(
  deps: VolunteerDeps,
  shiftId: unknown,
): Promise<Authorized | typeof FORBIDDEN | typeof NOT_FOUND> {
  if (typeof shiftId !== "string" || shiftId === "") return NOT_FOUND;
  const shift = await deps.shifts.get(shiftId);
  if (!shift) return NOT_FOUND;
  const event = await deps.events.get(shift.eventId);
  if (!event) return NOT_FOUND;
  if (!deps.user || !canVolunteerIn(deps.user, event.orgId)) return FORBIDDEN;
  return { shiftId: shift.id, volunteerId: deps.user.id };
}

/** Signs the current user up for a shift if they volunteer for its org and the PRD signup rules allow it. */
export async function signUpForShift(deps: VolunteerDeps, shiftId: unknown): Promise<SignupResult> {
  const auth = await authorize(deps, shiftId);
  if ("status" in auth) return auth;
  const check = await deps.shifts.signUp(auth.shiftId, auth.volunteerId, deps.now().toISOString());
  if (check.allowed) return { status: "signed-up", shiftId: auth.shiftId };
  if (check.reason === "unknown-shift") return NOT_FOUND;
  if (check.reason === "overlap") {
    return { status: "blocked", reason: "overlap", conflictingShiftIds: check.conflictingShiftIds };
  }
  return { status: "blocked", reason: check.reason };
}

/** Removes the current user from a shift they are on, if they volunteer for its org and it hasn't started. */
export async function withdrawFromShift(
  deps: VolunteerDeps,
  shiftId: unknown,
): Promise<WithdrawResult> {
  const auth = await authorize(deps, shiftId);
  if ("status" in auth) return auth;
  const check = await deps.shifts.withdraw(
    auth.shiftId,
    auth.volunteerId,
    deps.now().toISOString(),
  );
  if (check.allowed) return { status: "withdrawn", shiftId: auth.shiftId };
  if (check.reason === "unknown-shift") return NOT_FOUND;
  return { status: "blocked", reason: check.reason };
}
