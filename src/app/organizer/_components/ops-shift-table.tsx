import Link from "next/link";
import { LocalTime } from "@/app/organizer/_components/local-time";
import { setShiftCancelledAction } from "@/app/organizer/actions";
import {
  STATUS_PILL,
  pill,
  smallButton,
  smallDangerButton,
} from "@/app/organizer/_components/styles";
import type { Shift } from "@/lib/domain/shift";
import { shiftDisplayStatus } from "@/lib/domain/staffing-status";
import type { FormatOptions } from "@/lib/format/shift-time";

type OpsShiftTableProps = {
  eventId: string;
  shifts: readonly Shift[];
  editingShiftId?: string;
  formatOptions?: FormatOptions;
};

/** Assigned volunteers against the min and max marks, drawn on a scale a bit wider than the largest value. */
function StaffingMeter({ shift, alarm }: { shift: Shift; alarm: boolean }) {
  const assigned = shift.assignedVolunteerIds.length;
  const scale = Math.max(shift.maxStaff, assigned, 1) * 1.15;
  const pct = (n: number) => `${Math.min(100, (n / scale) * 100)}%`;
  return (
    <span
      aria-hidden="true"
      className="relative mr-2 hidden h-1.5 w-[110px] rounded-full bg-ops-gry align-middle sm:inline-block"
    >
      <i
        className={`absolute inset-y-0 left-0 rounded-full ${alarm ? "bg-alarm" : "bg-ops-blue"}`}
        style={{ width: pct(assigned) }}
      />
      <b
        className="absolute -inset-y-1 w-0.5 rounded bg-ops-ink"
        style={{ left: pct(shift.minStaff) }}
      />
      <b
        className="absolute -inset-y-1 w-0.5 rounded bg-ops-ink opacity-35"
        style={{ left: pct(shift.maxStaff) }}
      />
    </span>
  );
}

function CancelToggle({ shift }: { shift: Shift }) {
  const cancel = !shift.cancelled;
  return (
    <form action={setShiftCancelledAction} className="inline">
      <input type="hidden" name="shiftId" value={shift.id} />
      <input type="hidden" name="cancelled" value={String(cancel)} />
      <button type="submit" className={`${cancel ? smallDangerButton : smallButton} ml-1`}>
        {cancel ? "Cancel" : "Restore"}
      </button>
    </form>
  );
}

/** The organizer's dense shift table: staffing meter, status, and Edit / Cancel / Restore per row. */
export function OpsShiftTable({
  eventId,
  shifts,
  editingShiftId,
  formatOptions,
}: OpsShiftTableProps) {
  if (shifts.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-ops-line p-6 text-center text-ops-muted">
        No shifts yet. Use the form to add the first one.
      </p>
    );
  }

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-ops-line text-[11px] text-ops-muted">
            <th scope="col" className="py-1.5 pr-2.5 pl-2.5 font-semibold">
              Date
            </th>
            <th scope="col" className="py-1.5 pr-2.5 font-semibold">
              Time
            </th>
            <th scope="col" className="py-1.5 pr-2.5 font-semibold">
              Staffing
            </th>
            <th scope="col" className="py-1.5 pr-2.5 font-semibold">
              Status
            </th>
            <th scope="col" className="py-1.5 font-semibold">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shifts.map((shift) => {
            const status = shiftDisplayStatus(shift);
            const badge = STATUS_PILL[status];
            const understaffed = status === "understaffed";
            const editing = shift.id === editingShiftId;
            const struck = shift.cancelled ? "text-ops-muted line-through" : "";
            return (
              <tr
                key={shift.id}
                data-shift-id={shift.id}
                data-status={status}
                aria-current={editing ? "true" : undefined}
                className={`border-b border-ops-line ${understaffed ? "shadow-[inset_3px_0_0_var(--color-alarm)]" : ""} ${editing ? "bg-ops-gry" : ""}`}
              >
                <td className={`py-2 pr-2.5 pl-2.5 whitespace-nowrap ${struck}`}>
                  <LocalTime
                    start={shift.start}
                    end={shift.end}
                    show="day"
                    formatOptions={formatOptions}
                  />
                </td>
                <td className={`py-2 pr-2.5 font-mono text-xs whitespace-nowrap ${struck}`}>
                  <LocalTime
                    start={shift.start}
                    end={shift.end}
                    show="time"
                    formatOptions={formatOptions}
                  />
                </td>
                <td className={`py-2 pr-2.5 whitespace-nowrap ${struck}`}>
                  <StaffingMeter shift={shift} alarm={understaffed} />
                  <span className="font-mono text-xs">
                    {`${shift.assignedVolunteerIds.length}/${shift.minStaff}–${shift.maxStaff}`}
                  </span>
                </td>
                <td className="py-2 pr-2.5">
                  <span className={`${pill} ${badge.className}`}>{badge.label}</span>
                </td>
                <td className="py-2 pr-2.5 text-right whitespace-nowrap">
                  {!shift.cancelled && (
                    <Link
                      href={`/organizer/events/${eventId}?shift=${shift.id}`}
                      className={smallButton}
                      scroll={false}
                    >
                      Edit
                    </Link>
                  )}
                  <CancelToggle shift={shift} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
