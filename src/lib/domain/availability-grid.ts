/**
 * Pure time math for the availability calendar (#13): a day column is `dayMinutes` tall, and
 * positions are minutes from that day's local midnight. No Date, no time zones: callers pass
 * epoch-ms day bounds that the browser worked out (src/lib/format/week.ts).
 */

export const MINUTES_PER_DAY = 1440;
/** The calendar lightly snaps to the hour and half hour... */
export const SNAP_STEP_MINUTES = 30;
/** ...when the pointer is within this many minutes of one. Elsewhere it keeps minute precision. */
export const SNAP_RADIUS_MINUTES = 4;

const MS_PER_MINUTE = 60_000;

export type SnapOptions = {
  readonly step?: number;
  readonly radius?: number;
  /** The day's length: 1440, or 1380 / 1500 on daylight-saving days. */
  readonly dayMinutes?: number;
};

function clamp(value: number, max: number): number {
  return Math.min(Math.max(value, 0), max);
}

/** Rounds to a whole minute, pulled onto :00 or :30 when within the snap radius, clamped to the day. */
export function snapMinute(
  minute: number,
  {
    step = SNAP_STEP_MINUTES,
    radius = SNAP_RADIUS_MINUTES,
    dayMinutes = MINUTES_PER_DAY,
  }: SnapOptions = {},
): number {
  const nearest = Math.round(minute / step) * step;
  const snapped = Math.abs(minute - nearest) <= radius ? nearest : Math.round(minute);
  return clamp(snapped, dayMinutes);
}

/** A pointer's offset from the top of a day column, in pixels, as (unrounded) minutes from midnight. */
export function offsetToMinute(
  offsetPx: number,
  pxPerMinute: number,
  dayMinutes = MINUTES_PER_DAY,
): number {
  return clamp(offsetPx / pxPerMinute, dayMinutes);
}

export type MinuteRange = { readonly startMinute: number; readonly endMinute: number };

/** The range a drag from `anchor` to `current` selects, both ends snapped. Null when it is empty. */
export function dragSelection(
  anchor: number,
  current: number,
  options: SnapOptions = {},
): MinuteRange | null {
  const a = snapMinute(anchor, options);
  const b = snapMinute(current, options);
  if (a === b) return null;
  return { startMinute: Math.min(a, b), endMinute: Math.max(a, b) };
}

export type DaySegment = MinuteRange & {
  readonly id: string;
  /** The window started on an earlier day. */
  readonly continuesBefore: boolean;
  /** The window ends on a later day. */
  readonly continuesAfter: boolean;
};

/** The part of each window inside the day [dayStartMs, dayEndMs), in minutes from the day's start, ordered by start. */
export function daySegments(
  windows: readonly { readonly id: string; readonly start: string; readonly end: string }[],
  dayStartMs: number,
  dayEndMs: number,
): DaySegment[] {
  const segments: DaySegment[] = [];
  for (const w of windows) {
    const start = Date.parse(w.start);
    const end = Date.parse(w.end);
    if (end <= dayStartMs || start >= dayEndMs) continue;
    segments.push({
      id: w.id,
      startMinute: (Math.max(start, dayStartMs) - dayStartMs) / MS_PER_MINUTE,
      endMinute: (Math.min(end, dayEndMs) - dayStartMs) / MS_PER_MINUTE,
      continuesBefore: start < dayStartMs,
      continuesAfter: end > dayEndMs,
    });
  }
  return segments.sort((a, b) => a.startMinute - b.startMinute);
}

/** Minutes from midnight as 24-hour "HH:MM" ("24:00" for the end of the day). */
export function minuteLabel(minute: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}
