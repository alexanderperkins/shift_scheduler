"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { saveEventAction } from "@/app/organizer/actions";
import { Field } from "@/app/organizer/_components/field";
import {
  banner,
  button,
  card,
  cardTitle,
  input,
  primaryButton,
} from "@/app/organizer/_components/styles";
import { EVENT_CATEGORIES, EVENT_CATEGORY_LABELS, type OrgEvent } from "@/lib/domain/event";
import { validateEventInput, type EventInputErrors } from "@/lib/domain/event-input";

type EventFormProps = {
  /** The event to edit; omit to create one. */
  event?: OrgEvent;
  /** For a new event: the org it is created in. */
  orgId?: string;
  /** Called after an existing event is saved, so the page can close the form. */
  onSaved?: () => void;
};

const DENIED: Record<"forbidden" | "not-found", string> = {
  forbidden: "You don't have permission to edit events in this organization. Nothing was saved.",
  "not-found": "This event no longer exists. Nothing was saved.",
};

/** Event details form. Validates in the browser for quick feedback; the Server Action validates again. */
export function EventForm({ event, orgId, onSaved }: EventFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const initial = {
    name: event?.name ?? "",
    category: event?.category ?? "",
    address: event?.address ?? "",
    description: event?.description ?? "",
    link: event?.link ?? "",
  };
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<EventInputErrors>({});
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
    const local = validateEventInput(values);
    if (!local.ok) {
      setErrors(local.errors);
      setMessage({ kind: "error", text: "Fix the highlighted fields. Nothing was saved." });
      return;
    }
    startTransition(async () => {
      const result = await saveEventAction(event?.id ?? null, values, orgId);
      if (result.status === "saved") {
        setErrors({});
        setMessage({ kind: "ok", text: event ? "Event saved." : "Event created. Now add shifts." });
        if (!event) router.push(`/organizer/events/${result.id}`);
        else onSaved?.();
      } else if (result.status === "invalid") {
        setErrors(result.errors);
        setMessage({ kind: "error", text: "Fix the highlighted fields. Nothing was saved." });
      } else {
        setMessage({ kind: "error", text: DENIED[result.status] });
      }
    });
  }

  function discard() {
    setValues(initial);
    setErrors({});
    setMessage(null);
  }

  return (
    <section className={card} aria-labelledby="h-event">
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <h2 id="h-event" className={cardTitle}>
          Event details
        </h2>
        <p className="m-0 flex-1 text-xs text-ops-muted">Name and category are required.</p>
      </div>
      {message?.kind === "error" && (
        <p role="alert" className={banner}>
          {message.text}
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="grid gap-3">
        <Field id="ev-name" label="Event name" error={errors.name}>
          {(props) => (
            <input
              {...props}
              className={input}
              autoComplete="off"
              value={values.name}
              onChange={(e) => set("name", e.target.value)}
            />
          )}
        </Field>
        <Field id="ev-category" label="Category" error={errors.category}>
          {(props) => (
            <select
              {...props}
              className={input}
              value={values.category}
              onChange={(e) => set("category", e.target.value)}
            >
              <option value="">Choose a category</option>
              {EVENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {EVENT_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field id="ev-address" label="Address" optional error={errors.address}>
          {(props) => (
            <input
              {...props}
              className={input}
              autoComplete="off"
              value={values.address}
              onChange={(e) => set("address", e.target.value)}
            />
          )}
        </Field>
        <Field id="ev-description" label="Description" optional error={errors.description}>
          {(props) => (
            <textarea
              {...props}
              className={`${input} h-auto min-h-24 py-2`}
              rows={4}
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
            />
          )}
        </Field>
        <Field id="ev-link" label="Link" optional error={errors.link}>
          {(props) => (
            <input
              {...props}
              type="url"
              inputMode="url"
              placeholder="https://"
              className={input}
              autoComplete="off"
              value={values.link}
              onChange={(e) => set("link", e.target.value)}
            />
          )}
        </Field>
        <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
          <span role="status" className="mr-auto text-xs text-ops-muted">
            {message?.kind === "ok" ? message.text : event ? "" : "New event, not saved yet"}
          </span>
          <button type="button" className={button} onClick={discard} disabled={pending}>
            Discard
          </button>
          <button type="submit" className={primaryButton} disabled={pending}>
            {pending ? "Saving…" : event ? "Save event" : "Create event"}
          </button>
        </div>
      </form>
    </section>
  );
}
