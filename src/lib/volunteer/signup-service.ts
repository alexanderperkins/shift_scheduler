import type { CurrentUser } from "@/lib/domain/permissions";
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
  | { readonly status: "blocked"; readonly reason: "not-assigned" | "shift-started" }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

export async function signUpForShift(deps: VolunteerDeps, shiftId: unknown): Promise<SignupResult> {
  throw new Error(`not implemented: signUpForShift(${deps.user?.id}, ${String(shiftId)})`);
}

export async function withdrawFromShift(
  deps: VolunteerDeps,
  shiftId: unknown,
): Promise<WithdrawResult> {
  throw new Error(`not implemented: withdrawFromShift(${deps.user?.id}, ${String(shiftId)})`);
}
