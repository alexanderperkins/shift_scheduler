"use client";

import { useActionState } from "react";
import { createInviteAction, type InviteState } from "@/app/orgs/actions";
import { banner, input, primaryButton } from "@/app/organizer/_components/styles";
import { useInBrowser } from "@/app/organizer/_components/use-in-browser";
import { ROLES as ALL_ROLES } from "@/lib/domain/org-admin";
import { ROLE_LABELS } from "@/lib/format/role-label";
import { formatShiftDay, type FormatOptions } from "@/lib/format/shift-time";

const INITIAL: InviteState = {};
/** Lowest first, so the default (volunteer) leads the list. */
const ROLES = [...ALL_ROLES].reverse();
/** Server rendering and hydration use a fixed zone and locale; the browser then uses its own. */
const SERVER_FORMAT: FormatOptions = { timeZone: "UTC", locale: "en-US" };

/**
 * The link just created. It also renders on the server (a form post without JavaScript), where there is
 * no `window`: there it shows the path, and the browser fills in its own origin after hydration.
 */
export function InviteResult({ state }: { state: InviteState }) {
  const inBrowser = useInBrowser();
  if (!state.path || !state.role || !state.expiresAt) return null;
  const link = inBrowser ? new URL(state.path, window.location.origin).toString() : state.path;

  return (
    <div
      className="flex flex-col gap-2 rounded-md border border-ops-grn-ink bg-ops-grn px-2.5 py-2 text-[13px] text-ops-grn-ink"
      role="status"
    >
      <span>
        Invite link for one {ROLE_LABELS[state.role].toLowerCase()}, valid until{" "}
        {formatShiftDay(state.expiresAt, inBrowser ? {} : SERVER_FORMAT)}. Copy it now: it
        won&apos;t be shown again.
      </span>
      <input
        readOnly
        value={link}
        aria-label="Invite link"
        onFocus={(e) => e.currentTarget.select()}
        className={`${input} w-full font-mono text-[13px]`}
      />
    </div>
  );
}

/** Creates an invite link and shows it once. Only a hash is stored, so the link can't be shown again. */
export function InviteForm({ orgId }: { orgId: string }) {
  const [state, action, pending] = useActionState(createInviteAction, INITIAL);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="orgId" value={orgId} />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-ops-muted">Role</span>
          <select name="role" defaultValue="VOLUNTEER" className={`${input} w-48`}>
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
        <p role="alert" className={`m-0 ${banner}`}>
          {state.message}
        </p>
      )}
      <InviteResult state={state} />
    </form>
  );
}
