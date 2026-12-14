"use client";

import { useActionState } from "react";
import { draftScheduleAction, type DraftActionState } from "@/app/organizer/actions";
import { button } from "@/app/organizer/_components/styles";

/** Runs the AI (or rule-based) drafter for the event and shows how it went. */
export function DraftScheduleButton({ eventId }: { eventId: string }) {
  const [state, action, pending] = useActionState<DraftActionState, FormData>(
    draftScheduleAction,
    null,
  );
  return (
    <form action={action} className="flex flex-wrap items-center gap-2.5">
      <input type="hidden" name="eventId" value={eventId} />
      <button type="submit" className={button} disabled={pending} aria-busy={pending}>
        {pending ? "Drafting…" : "✨ Draft schedule"}
      </button>
      <p
        role="status"
        className={`m-0 text-xs ${state && !state.ok ? "text-ops-err" : "text-ops-muted"}`}
      >
        {pending ? "Claude is reading shifts and availability…" : (state?.message ?? "")}
      </p>
    </form>
  );
}
