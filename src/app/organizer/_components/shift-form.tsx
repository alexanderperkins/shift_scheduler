"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { saveShiftAction } from "@/app/organizer/actions";
import { Field } from "@/app/organizer/_components/field";
import { useInBrowser } from "@/app/organizer/_components/use-in-browser";
import {
  banner,
  button,
  card,
  cardTitle,
  input,
  primaryButton,
} from "@/app/organizer/_components/styles";
import type { Shift } from "@/lib/domain/shift";
import { validateShiftInput, type ShiftInputErrors } from "@/lib/domain/shift-input";
import { isoToLocalInput, localInputToIso } from "@/lib/format/datetime-local";

type ShiftFormProps = {
  eventId: string;
  /** The shift to edit; omit to add one. */
  shift?: Shift;
  /** Where a new shift starts by default: the end of the event's latest shift. */
  suggestedStart?: string;
};

const DENIED: Record<"forbidden" | "not-found", string> = {
  forbidden: "You don't have permission to edit this event's shifts. Nothing was saved.",
  "not-found": "This shift or event no longer exists. Nothing was saved.",
};

/**
 * Add / edit shift form. datetime-local inputs hold the browser's local time, so the form only
 * renders in the browser (server and browser zones can differ) and converts to UTC before saving.
 */
export function ShiftForm(props: ShiftFormProps) {
  const inBrowser = useInBrowser();
  const title = props.shift ? "Edit shift" : "Add shift";
  return (
    <section className={card} aria-labelledby="h-shift">
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <h2 id="h-shift" className={cardTitle}>
          {title}
        </h2>
        <p className="m-0 flex-1 text-xs text-ops-muted">
          {props.shift
            ? `${props.shift.assignedVolunteerIds.length} volunteer(s) signed up`
            : "Times are in your local time zone."}
        </p>
      </div>
      {inBrowser ? (
        <ShiftFields key={props.shift?.id ?? "new"} {...props} />
      ) : (
        <p className="text-xs text-ops-muted">Loading form…</p>
      )}
    </section>
  );
}

function ShiftFields({ eventId, shift, suggestedStart }: ShiftFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState(() => ({
    start: shift
      ? isoToLocalInput(shift.start)
      : suggestedStart
        ? isoToLocalInput(suggestedStart)
        : "",
    end: shift ? isoToLocalInput(shift.end) : "",
    minStaff: shift ? String(shift.minStaff) : "",
    maxStaff: shift ? String(shift.maxStaff) : "",
  }));
  const [errors, setErrors] = useState<ShiftInputErrors>({});
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  function set(field: keyof typeof values, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = {
      ...values,
      start: localInputToIso(values.start),
      end: localInputToIso(values.end),
    };
    const local = validateShiftInput(raw);
    if (!local.ok) {
      setErrors(local.errors);
      setMessage({ kind: "error", text: "Fix the highlighted fields. Nothing was saved." });
      return;
    }
    startTransition(async () => {
      const result = await saveShiftAction(eventId, shift?.id ?? null, raw);
      if (result.status === "saved") {
        setErrors({});
        if (shift) {
          router.push(`/organizer/events/${eventId}`, { scroll: false });
        } else {
          setValues({
            start: values.end,
            end: "",
            minStaff: values.minStaff,
            maxStaff: values.maxStaff,
          });
          setMessage({ kind: "ok", text: "Shift added." });
        }
      } else if (result.status === "invalid") {
        setErrors(result.errors);
        setMessage({ kind: "error", text: "Fix the highlighted fields. Nothing was saved." });
      } else {
        setMessage({ kind: "error", text: DENIED[result.status] });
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
      <form onSubmit={onSubmit} noValidate className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Field id="sh-start" label="Start" error={errors.start}>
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
        </div>
        <div className="col-span-2">
          <Field id="sh-end" label="End" error={errors.end}>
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
        </div>
        <Field id="sh-min" label="Min staff" error={errors.minStaff}>
          {(p) => (
            <input
              {...p}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              className={input}
              value={values.minStaff}
              onChange={(e) => set("minStaff", e.target.value)}
            />
          )}
        </Field>
        <Field id="sh-max" label="Max staff" error={errors.maxStaff}>
          {(p) => (
            <input
              {...p}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              className={input}
              value={values.maxStaff}
              onChange={(e) => set("maxStaff", e.target.value)}
            />
          )}
        </Field>
        <div className="col-span-2 mt-1 flex flex-wrap items-center justify-end gap-2">
          <span role="status" className="mr-auto text-xs text-ops-muted">
            {message?.kind === "ok" ? message.text : ""}
          </span>
          {shift && (
            <Link href={`/organizer/events/${eventId}`} scroll={false} className={button}>
              Close
            </Link>
          )}
          <button type="submit" className={primaryButton} disabled={pending}>
            {pending ? "Saving…" : shift ? "Save shift" : "Add shift"}
          </button>
        </div>
      </form>
    </>
  );
}
