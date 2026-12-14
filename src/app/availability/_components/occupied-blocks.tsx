import { daySegments, minuteLabel } from "@/lib/domain/availability-grid";
import type { OccupiedShift } from "@/lib/domain/occupied-shifts";

type OccupiedBlocksProps = {
  readonly shifts: readonly OccupiedShift[];
  readonly dayStartMs: number;
  readonly dayEndMs: number;
  readonly pxPerMinute: number;
};

/**
 * The shifts the volunteer is signed up for on one calendar day, drawn as "Occupied" blocks over their
 * availability. Read-only: withdrawing happens on the volunteer shifts page. Pointer presses on a block
 * don't start a new availability drag.
 */
export function OccupiedBlocks({ shifts, dayStartMs, dayEndMs, pxPerMinute }: OccupiedBlocksProps) {
  const names = new Map(shifts.map((s) => [s.id, s.eventName]));
  return daySegments(shifts, dayStartMs, dayEndMs).map((s) => (
    <div
      key={s.id}
      data-occupied-shift={s.id}
      title={`Occupied: ${names.get(s.id)}`}
      className={`absolute inset-x-2 z-10 overflow-hidden border-l-4 border-ops-blue bg-[repeating-linear-gradient(135deg,var(--ops-bg)_0_6px,color-mix(in_srgb,var(--ops-blue)_18%,var(--ops-bg))_6px_12px)] px-1.5 py-0.5 text-[11px] leading-tight text-ops-blue ${s.continuesBefore ? "rounded-b-md" : s.continuesAfter ? "rounded-t-md" : "rounded-md"}`}
      style={{
        top: s.startMinute * pxPerMinute,
        height: Math.max((s.endMinute - s.startMinute) * pxPerMinute, 14),
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="font-semibold">Occupied</span> · {names.get(s.id)}
      <span className="block tabular-nums">
        {s.continuesBefore ? "…" : minuteLabel(s.startMinute)}–
        {s.continuesAfter ? "…" : minuteLabel(s.endMinute)}
      </span>
    </div>
  ));
}
