/** A time a volunteer can work. `start`/`end` are ISO 8601 UTC; the interval is half-open [start, end). */
export type AvailabilityWindow = {
  readonly volunteerId: string;
  readonly start: string;
  readonly end: string;
};

/** A stored availability window, as the repository returns it. */
export type Availability = AvailabilityWindow & { readonly id: string };

type TimeRange = { readonly start: string; readonly end: string };

/** A half-open interval in epoch milliseconds. */
type Span = { readonly start: number; readonly end: number };

/** One volunteer's windows as spans, joined where they overlap or touch, ordered by start. */
function mergedSpans(windows: readonly AvailabilityWindow[], volunteerId: string): Span[] {
  const spans = windows
    .filter((window) => window.volunteerId === volunteerId)
    .map((window) => ({ start: Date.parse(window.start), end: Date.parse(window.end) }))
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: Span[] = [];
  for (const span of spans) {
    const last = merged.at(-1);
    if (last && span.start <= last.end) {
      merged[merged.length - 1] = { start: last.start, end: Math.max(last.end, span.end) };
    } else {
      merged.push(span);
    }
  }
  return merged;
}

/** True when `volunteerId`'s windows cover all of `range`. Touching or overlapping windows count as one. */
export function isAvailable(
  windows: readonly AvailabilityWindow[],
  volunteerId: string,
  range: TimeRange,
): boolean {
  const start = Date.parse(range.start);
  const end = Date.parse(range.end);
  return mergedSpans(windows, volunteerId).some((span) => span.start <= start && span.end >= end);
}

/** What adding a window does: the merged window to save, and the stored windows it replaces. */
export type AddWindowPlan = {
  readonly window: AvailabilityWindow;
  readonly absorbedIds: readonly string[];
};

/**
 * Plans adding `added` to the stored windows: every stored window of the same volunteer that
 * overlaps or touches it (directly or through another absorbed window) is merged into one.
 */
export function planAddWindow(
  _existing: readonly Availability[],
  _added: AvailabilityWindow,
): AddWindowPlan {
  throw new Error("not implemented");
}
