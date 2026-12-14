import type { ShiftDisplayStatus } from "@/lib/domain/staffing-status";

/** Shared class names for the ops console, so pages and forms look the same. */
export const card = "rounded-[14px] border border-ops-line bg-ops-card p-5";
export const cardTitle = "m-0 text-[15px] font-semibold";
export const input =
  "h-10 w-full rounded-md border border-ops-line bg-ops-field px-2.5 text-base text-ops-ink sm:text-sm aria-[invalid=true]:border-ops-err aria-[invalid=true]:shadow-[inset_3px_0_0_var(--ops-err)]";
export const button =
  "inline-flex min-h-9 items-center justify-center rounded-md border border-ops-line bg-ops-card px-3 text-[13px] font-semibold text-ops-ink hover:border-ops-muted disabled:cursor-not-allowed disabled:opacity-40";
export const primaryButton =
  "inline-flex min-h-9 items-center justify-center rounded-md border border-ops-primary bg-ops-primary px-3 text-[13px] font-semibold text-ops-primary-ink disabled:cursor-not-allowed disabled:opacity-40";
const smallButtonBase =
  "inline-flex min-h-[30px] items-center justify-center rounded-md border border-ops-line bg-ops-card px-2.5 text-xs font-semibold hover:border-ops-muted";
export const smallButton = `${smallButtonBase} text-ops-ink`;
export const smallDangerButton = `${smallButtonBase} text-ops-err`;
export const banner =
  "mb-3 rounded-md border border-ops-err bg-ops-err-soft px-2.5 py-2 text-[13px] text-ops-err";

export const STATUS_PILL: Record<ShiftDisplayStatus, { label: string; className: string }> = {
  understaffed: { label: "Understaffed", className: "bg-alarm text-white" },
  covered: { label: "Covered", className: "bg-ops-grn text-ops-grn-ink" },
  overstaffed: { label: "Overstaffed", className: "bg-ops-amb text-ops-amb-ink" },
  cancelled: { label: "Cancelled", className: "bg-ops-gry text-ops-gry-ink" },
};

export const pill =
  "inline-block whitespace-nowrap rounded px-[7px] py-0.5 text-[11px] font-semibold";

/** A compact select that sits inline next to a small button (draft Replace, Invite). */
export const smallSelect =
  "h-[30px] max-w-[12rem] rounded-md border border-ops-line bg-ops-field px-2 text-xs text-ops-ink";
