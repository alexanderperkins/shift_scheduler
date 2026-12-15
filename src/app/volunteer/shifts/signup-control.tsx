"use client";

import { useActionState } from "react";
import { signUpAction, withdrawAction } from "@/app/volunteer/actions";
import { signupResultMessage } from "@/lib/volunteer/signup-messages";
import type { SignupResult, WithdrawResult } from "@/lib/volunteer/signup-service";

type SignupControlProps = {
  shiftId: string;
  mine: boolean;
  full: boolean;
  started: boolean;
  /** Checked in to this shift (issue #18): withdrawing is no longer allowed. */
  checkedIn?: boolean;
};

type Result = SignupResult | WithdrawResult;

/** Sends the form to the right Server Action, so one state holds the latest result. */
async function submit(_prev: Result | null, formData: FormData): Promise<Result> {
  return formData.get("intent") === "withdraw"
    ? withdrawAction(null, formData)
    : signUpAction(null, formData);
}

/**
 * Sign up or Withdraw for one shift. Disabled buttons are a convenience only: the server checks the
 * role and every signup rule again.
 */
export function SignupControl({
  shiftId,
  mine,
  full,
  started,
  checkedIn = false,
}: SignupControlProps) {
  const [result, action, pending] = useActionState(submit, null);
  const message = signupResultMessage(result);

  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="shiftId" value={shiftId} />
      <input type="hidden" name="intent" value={mine ? "withdraw" : "signup"} />
      <button
        type="submit"
        disabled={pending || started || (!mine && full) || (mine && checkedIn)}
        className="rounded-md border border-zinc-300 px-3 py-1 text-sm font-medium hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
      >
        {mine ? "Withdraw" : "Sign up"}
      </button>
      {message && (
        <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
          {message}
        </p>
      )}
    </form>
  );
}
