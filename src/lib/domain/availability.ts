/** A time a volunteer can work. `start`/`end` are ISO 8601 UTC; the interval is half-open [start, end). */
export type AvailabilityWindow = {
  readonly volunteerId: string;
  readonly start: string;
  readonly end: string;
};

/** A stored availability window, as the repository returns it. */
export type Availability = AvailabilityWindow & { readonly id: string };

type TimeRange = { readonly start: string; readonly end: string };

/** True when `volunteerId`'s windows cover all of `range`. Touching or overlapping windows count as one. */
export function isAvailable(
  _windows: readonly AvailabilityWindow[],
  _volunteerId: string,
  _range: TimeRange,
): boolean {
  throw new Error("not implemented");
}
