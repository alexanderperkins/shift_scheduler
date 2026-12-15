"use client";

import { useActionState, type ReactNode } from "react";

/** Fired on window after any ActionForm succeeds, so the bell can refresh its count. */
export const ACTION_SUCCEEDED_EVENT = "action-form:succeeded";

export type ActionFormState = { readonly ok: boolean; readonly message: string } | null;

type ActionFormProps = {
  action: (previous: ActionFormState, formData: FormData) => Promise<ActionFormState>;
  /** Hidden fields sent with the form, such as ids. */
  hidden: Readonly<Record<string, string>>;
  submitLabel: string;
  buttonClassName: string;
  className?: string;
  /** Extra fields, such as a select, shown before the button. */
  children?: ReactNode;
};

/** A small form for one Server Action, with its result line under the button. */
export function ActionForm({
  action,
  hidden,
  submitLabel,
  buttonClassName,
  className = "flex flex-wrap items-center gap-2",
  children,
}: ActionFormProps) {
  const [state, run, pending] = useActionState<ActionFormState, FormData>(
    async (previous, formData) => {
      const next = await action(previous, formData);
      // Announced right away: the form itself may be gone once the page refreshes.
      if (next?.ok) window.dispatchEvent(new Event(ACTION_SUCCEEDED_EVENT));
      return next;
    },
    null,
  );
  return (
    <form action={run} className={className}>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <button type="submit" className={buttonClassName} disabled={pending} aria-busy={pending}>
        {submitLabel}
      </button>
      {state && (
        <span role="status" className={`text-xs ${state.ok ? "text-ops-muted" : "text-ops-err"}`}>
          {state.message}
        </span>
      )}
    </form>
  );
}
