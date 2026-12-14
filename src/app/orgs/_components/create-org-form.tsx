"use client";

import { useActionState } from "react";
import { createOrgAction, type CreateOrgState } from "@/app/orgs/actions";
import {
  card,
  errorBanner,
  input,
  label,
  muted,
  primaryButton,
} from "@/app/orgs/_components/styles";
import { ORG_NAME_LIMIT } from "@/lib/domain/org-admin";

const INITIAL: CreateOrgState = {};

/** The name form for a new org. The Server Action validates the name and redirects on success. */
export function CreateOrgForm() {
  const [state, action, pending] = useActionState(createOrgAction, INITIAL);
  const nameError = state.errors?.name;

  return (
    <form action={action} className={`${card} flex flex-col gap-4 px-6 py-6`}>
      <p className={muted}>
        You&apos;ll be its org admin: you can invite members, choose who organizes events, and
        remove people.
      </p>
      {state.message && (
        <p role="alert" className={errorBanner}>
          {state.message}
        </p>
      )}
      <label className="flex flex-col gap-1.5">
        <span className={label}>Organization name</span>
        <input
          name="name"
          required
          maxLength={ORG_NAME_LIMIT}
          autoComplete="organization"
          placeholder="e.g. Campus Food Bank"
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? "org-name-error" : undefined}
          className={input}
        />
        {nameError && (
          <span id="org-name-error" className="text-sm text-[#8a1515]">
            {nameError}
          </span>
        )}
      </label>
      <div>
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Creating…" : "Create organization"}
        </button>
      </div>
    </form>
  );
}
