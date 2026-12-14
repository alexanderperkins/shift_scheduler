"use client";

import { useInBrowser } from "@/app/organizer/_components/use-in-browser";
import { formatShiftRange, type FormatOptions } from "@/lib/format/shift-time";

const HYDRATION_FORMAT: FormatOptions = { timeZone: "UTC", locale: "en-US" };

/**
 * A window's start and end in the viewer's time zone, with the date shown again when it ends on
 * another day. Server rendering and hydration use UTC / en-US, then the browser re-renders locally.
 */
export function LocalRange({ start, end }: { start: string; end: string }) {
  return formatShiftRange(start, end, useInBrowser() ? {} : HYDRATION_FORMAT);
}
