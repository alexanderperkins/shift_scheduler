/** Local-time week and day bounds for the availability calendar. They read the runtime's time zone, so call them in the browser. */

export type LocalDay = {
  /** Local midnight, as epoch ms. */
  readonly startMs: number;
  /** The next local midnight, as epoch ms. */
  readonly endMs: number;
  /** The day's length in minutes: 1440, or 1380 / 1500 when the clocks change. */
  readonly minutes: number;
  /** The local calendar date. */
  readonly year: number;
  readonly month: number;
  readonly date: number;
};

/** Local Monday 00:00 of the week that contains `date` (weeks run Monday to Sunday). */
export function startOfLocalWeek(date: Date): Date {
  const sinceMonday = (date.getDay() + 6) % 7;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - sinceMonday);
}

/** The local day `offset` days after `weekStart`. */
export function localDay(weekStart: Date, offset: number): LocalDay {
  const y = weekStart.getFullYear();
  const m = weekStart.getMonth();
  const d = weekStart.getDate() + offset;
  const start = new Date(y, m, d);
  const end = new Date(y, m, d + 1);
  return {
    startMs: start.getTime(),
    endMs: end.getTime(),
    minutes: Math.round((end.getTime() - start.getTime()) / 60_000),
    year: start.getFullYear(),
    month: start.getMonth(),
    date: start.getDate(),
  };
}

/** `minute` minutes after the day's local midnight, as ISO 8601 UTC. */
export function minuteToIso(day: LocalDay, minute: number): string {
  return new Date(day.startMs + minute * 60_000).toISOString();
}
