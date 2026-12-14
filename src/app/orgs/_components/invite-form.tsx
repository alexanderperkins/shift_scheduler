"use client";

import { useActionState } from "react";
import { createInviteAction, type InviteState } from "@/app/orgs/actions";
import { errorBanner, input, label, okBanner, primaryButton } from "@/app/orgs/_components/styles";
import { ROLE_LABELS } from "@/lib/format/role-label";
import { formatShiftDay } from "@/lib/format/shift-time";

const INITIAL: InviteState = {};
const ROLES = ["VOLUNTEER", "ORGANIZER", "ORG_ADMIN"] as const;

/** Creates an invite link and shows it once. Only a hash is stored, so the link can't be shown again. */
export function InviteForm({ orgId }: { orgId: string }) {
  const [state, action, pending] = useActionState(createInviteAction, INITIAL);
  // The action only runs in the browser, so `window` exists whenever there is a path to show.
  const link = state.path ? new URL(state.path, window.location.origin).toString() : null;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="orgId" value={orgId} />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5">
          <span className={label}>Role</span>
          <select name="role" defaultValue="VOLUNTEER" className={input}>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Creating…" : "Create invite link"}
        </button>
      </div>
      {state.message && (
        <p role="alert" className={errorBanner}>
          {state.message}
        </p>
      )}
      {link && state.role && state.expiresAt && (
        <div className={`${okBanner} flex flex-col gap-2`} role="status">
          <span>
            Invite link for one {ROLE_LABELS[state.role].toLowerCase()}, valid until{" "}
            {formatShiftDay(state.expiresAt)}. Copy it now: it won&apos;t be shown again.
          </span>
          <input
            readOnly
            value={link}
            aria-label="Invite link"
            onFocus={(e) => e.currentTarget.select()}
            className={`${input} w-full font-mono text-[13px]`}
          />
        </div>
      )}
    </form>
  );
}
