"use client";

import { useState, useTransition, type FormEvent } from "react";
import { addAvailabilityAction } from "@/app/availability/actions";
import { Field } from "@/app/organizer/_components/field";
import { banner, card, cardTitle, input, primaryButton } from "@/app/organizer/_components/styles";
import { useInBrowser } from "@/app/organizer/_components/use-in-browser";
import {
  validateAvailabilityInput,
  type AvailabilityInputErrors,
} from "@/lib/domain/availability-input";
import { localInputToIso } from "@/lib/format/datetime-local";

const FIX_FIELDS = "Fix the highlighted fields. Nothing was saved.";

function savedText(mergedCount: number): string {
  if (mergedCount === 0) return "Availability added.";
  return `Added and merged with ${mergedCount} overlapping window${mergedCount === 1 ? "" : "s"}.`;
}

/**
 * Add availability form. datetime-local inputs hold the browser's local time, so the fields only
 * render in the browser and are converted to UTC before saving.
 */
export function AvailabilityForm() {
  const inBrowser = useInBrowser();
  return (
    <section className={card} aria-labelledby="h-add-availability">
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <h2 id="h-add-availability" className={cardTitle}>
          Add availability
        </h2>
        <p className="m-0 flex-1 text-xs text-ops-muted">Times are in your local time zone.</p>
      </div>
      {inBrowser ? <AvailabilityFields /> : <p className="text-xs text-ops-muted">Loading form…</p>}
    </section>
  );
}

function AvailabilityFields() {
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState({ start: "", end: "" });
  const [errors, setErrors] = useState<AvailabilityInputErrors>({});
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  function set(field: keyof typeof values, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = { start: localInputToIso(values.start), end: localInputToIso(values.end) };
    const local = validateAvailabilityInput(raw);
    if (!local.ok) {
      setErrors(local.errors);
      setMessage({ kind: "error", text: FIX_FIELDS });
      return;
    }
    startTransition(async () => {
      const result = await addAvailabilityAction(raw);
      if (result.status === "saved") {
        setErrors({});
        setValues({ start: "", end: "" });
        setMessage({ kind: "ok", text: savedText(result.mergedCount) });
      } else if (result.status === "invalid") {
        setErrors(result.errors);
        setMessage({ kind: "error", text: FIX_FIELDS });
      } else {
        setMessage({
          kind: "error",
          text: "Only volunteers can set availability. Nothing was saved.",
        });
      }
    });
  }

  return (
    <>
      {message?.kind === "error" && (
        <p role="alert" className={banner}>
          {message.text}
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="grid gap-3 sm:grid-cols-2">
        <Field id="av-start" label="From" error={errors.start}>
          {(p) => (
            <input
              {...p}
              type="datetime-local"
              className={input}
              value={values.start}
              onChange={(e) => set("start", e.target.value)}
            />
          )}
        </Field>
        <Field id="av-end" label="Until" error={errors.end}>
          {(p) => (
            <input
              {...p}
              type="datetime-local"
              className={input}
              value={values.end}
              onChange={(e) => set("end", e.target.value)}
            />
          )}
        </Field>
        <div className="mt-1 flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
          <span role="status" className="mr-auto text-xs text-ops-muted">
            {message?.kind === "ok" ? message.text : ""}
          </span>
          <button type="submit" className={primaryButton} disabled={pending}>
            {pending ? "Saving…" : "Add window"}
          </button>
        </div>
      </form>
    </>
  );
}
