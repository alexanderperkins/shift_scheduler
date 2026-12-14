import type { SignupResult, WithdrawResult } from "@/lib/volunteer/signup-service";

/** The text shown after a sign-up or withdraw attempt, or null before the first one. */
export function signupResultMessage(result: SignupResult | WithdrawResult | null): string | null {
  throw new Error(`not implemented: signupResultMessage(${result?.status})`);
}
