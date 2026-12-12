"use client";

import { useInBrowser } from "@/app/organizer/_components/use-in-browser";
import { formatShiftDay, formatTimeRange, type FormatOptions } from "@/lib/format/shift-time";

const HYDRATION_FORMAT: FormatOptions = { timeZone: "UTC", locale: "en-US" };

type LocalTimeProps = {
  start: string;
  end: string;
  show: "day" | "time";
  /** Used for server rendering, hydration and tests. After hydration, the browser's own zone is used. */
  formatOptions?: FormatOptions;
};

/**
 * A shift's day or clock times in the viewer's time zone. Server rendering and hydration use a fixed
 * zone and locale (UTC, en-US) so both sides print the same text; then the browser re-renders in its
 * local zone, matching what the datetime-local inputs show.
 */
export function LocalTime({ start, end, show, formatOptions }: LocalTimeProps) {
  const options = useInBrowser() ? {} : (formatOptions ?? HYDRATION_FORMAT);
  return show === "day" ? formatShiftDay(start, options) : formatTimeRange(start, end, options);
}
