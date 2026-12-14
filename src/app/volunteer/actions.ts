"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getEventRepository, getShiftRepository } from "@/lib/repositories";
import {
  signUpForShift,
  withdrawFromShift,
  type SignupResult,
  type VolunteerDeps,
  type WithdrawResult,
} from "@/lib/volunteer/signup-service";

// Thin wrappers for useActionState: the role check and the rules live in signup-service.ts.
// The form sends only a shift id, which is treated as untrusted. The volunteer is always the current user.

async function deps(): Promise<VolunteerDeps> {
  return {
    user: await getCurrentUser(),
    events: getEventRepository(),
    shifts: getShiftRepository(),
    now: () => new Date(),
  };
}

/** Refreshes every page that shows assignments or staffing, after a successful change only. */
function refresh(): void {
  revalidatePath("/volunteer", "layout");
  revalidatePath("/organizer", "layout");
  revalidatePath("/availability");
}

export async function signUpAction(
  _prev: SignupResult | null,
  formData: FormData,
): Promise<SignupResult> {
  const result = await signUpForShift(await deps(), formData.get("shiftId"));
  if (result.status === "signed-up") refresh();
  return result;
}

export async function withdrawAction(
  _prev: WithdrawResult | null,
  formData: FormData,
): Promise<WithdrawResult> {
  const result = await withdrawFromShift(await deps(), formData.get("shiftId"));
  if (result.status === "withdrawn") refresh();
  return result;
}
