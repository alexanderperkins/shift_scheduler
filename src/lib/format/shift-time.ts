export type FormatOptions = {
  /** IANA time zone; defaults to the runtime's local zone. */
  timeZone?: string;
  /** BCP 47 locale; defaults to the runtime's locale. */
  locale?: string;
};

/** Formats a UTC [start, end) range for display, showing the date once when both ends fall on the same local day. */
export function formatShiftRange(start: string, end: string, options: FormatOptions = {}): string {
  const { timeZone, locale } = options;
  const dateFormat = new Intl.DateTimeFormat(locale, {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const timeFormat = new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });

  const startDate = new Date(start);
  const endDate = new Date(end);
  const startDay = dateFormat.format(startDate);
  const endDay = dateFormat.format(endDate);
  const startTime = timeFormat.format(startDate);
  const endTime = timeFormat.format(endDate);

  return startDay === endDay
    ? `${startDay}, ${startTime} – ${endTime}`
    : `${startDay}, ${startTime} – ${endDay}, ${endTime}`;
}

/** Formats a shift's local day, such as "Sat, Dec 19". */
export function formatShiftDay(start: string, options: FormatOptions = {}): string {
  const { timeZone, locale } = options;
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(start));
}

/** Formats a shift's local start and end clock times, such as "2:00 PM – 5:30 PM". */
export function formatTimeRange(start: string, end: string, options: FormatOptions = {}): string {
  const { timeZone, locale } = options;
  const time = new Intl.DateTimeFormat(locale, { timeZone, hour: "numeric", minute: "2-digit" });
  return `${time.format(new Date(start))} – ${time.format(new Date(end))}`;
}
