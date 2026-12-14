"use server";

import type { SignupResult, WithdrawResult } from "@/lib/volunteer/signup-service";

export async function signUpAction(
  prev: SignupResult | null,
  formData: FormData,
): Promise<SignupResult> {
  throw new Error(`not implemented: signUpAction(${prev?.status}, ${formData.get("shiftId")})`);
}

export async function withdrawAction(
  prev: WithdrawResult | null,
  formData: FormData,
): Promise<WithdrawResult> {
  throw new Error(`not implemented: withdrawAction(${prev?.status}, ${formData.get("shiftId")})`);
}
