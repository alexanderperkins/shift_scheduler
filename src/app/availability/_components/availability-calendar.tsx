"use client";

import { useMemo, useRef, useState, useTransition, type PointerEvent } from "react";
import { addAvailabilityAction, removeAvailabilityAction } from "@/app/availability/actions";
import { OccupiedBlocks } from "@/app/availability/_components/occupied-blocks";
import { banner, button, card, cardTitle } from "@/app/organizer/_components/styles";
import { useInBrowser } from "@/app/organizer/_components/use-in-browser";
import {
  daySegments,
  dragSelection,
  minuteLabel,
  offsetToMinute,
  type MinuteRange,
} from "@/lib/domain/availability-grid";
import type { OccupiedShift } from "@/lib/domain/occupied-shifts";
import { localDay, minuteToIso, startOfLocalWeek, type LocalDay } from "@/lib/format/week";

/** One pixel per minute: a day column is 1440px tall, so dragging picks single minutes. */
const PX_PER_MINUTE = 1;
/** The calendar opens scrolled to 07:00. */
const FIRST_VISIBLE_MINUTE = 7 * 60;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

type CalendarWindow = { readonly id: string; readonly start: string; readonly end: string };
type Drag = { readonly dayIndex: number; readonly anchor: number; readonly current: number };
type Message = { readonly kind: "ok" | "error"; readonly text: string };

function durationLabel({ startMinute, endMinute }: MinuteRange): string {
  const total = endMinute - startMinute;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function savedText(mergedCount: number): string {
  if (mergedCount === 0) return "Availability added.";
  return `Added and merged with ${mergedCount} overlapping window${mergedCount === 1 ? "" : "s"}.`;
}

type CalendarProps = {
  readonly windows: readonly CalendarWindow[];
  /** Shifts the user is signed up for, drawn as read-only "Occupied" blocks. */
  readonly occupied?: readonly OccupiedShift[];
};

/**
 * Week calendar of the signed-in user's availability, with the shifts they are signed up for marked occupied. Drag down a day to add a window: times move
 * by the minute and snap lightly to :00 and :30. Click × on a window to remove it. Times are local;
 * the calendar renders only in the browser because it depends on the browser's time zone.
 */
export function AvailabilityCalendar({ windows, occupied = [] }: CalendarProps) {
  const inBrowser = useInBrowser();
  return (
    <section className={card} aria-labelledby="h-calendar">
      {inBrowser ? (
        <Calendar windows={windows} occupied={occupied} />
      ) : (
        <>
          <h2 id="h-calendar" className={cardTitle}>
            This week
          </h2>
          <p className="mt-2 text-xs text-ops-muted">Loading calendar…</p>
        </>
      )}
    </section>
  );
}

function Calendar({ windows, occupied = [] }: CalendarProps) {
  const [weekStart, setWeekStart] = useState(() => startOfLocalWeek(new Date()));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, startTransition] = useTransition();

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => localDay(weekStart, i)),
    [weekStart],
  );
  // Read the clock once, when the calendar mounts, so renders stay pure.
  const [now] = useState(() => Date.now());
  const today = new Date(now);
  const todayMs = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

  const scroller = useRef<HTMLDivElement | null>(null);
  const setScroller = (node: HTMLDivElement | null) => {
    if (node && scroller.current !== node) node.scrollTop = FIRST_VISIBLE_MINUTE * PX_PER_MINUTE;
    scroller.current = node;
  };

  function shiftWeek(weeks: number) {
    setWeekStart((w) => new Date(w.getFullYear(), w.getMonth(), w.getDate() + weeks * 7));
  }

  function minuteAt(e: PointerEvent<HTMLDivElement>, day: LocalDay): number {
    const rect = e.currentTarget.getBoundingClientRect();
    return offsetToMinute(e.clientY - rect.top, PX_PER_MINUTE, day.minutes);
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>, dayIndex: number) {
    if (e.button !== 0 || pending) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const minute = minuteAt(e, days[dayIndex]);
    setDrag({ dayIndex, anchor: minute, current: minute });
    setMessage(null);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>, dayIndex: number) {
    if (!drag || drag.dayIndex !== dayIndex) return;
    const current = minuteAt(e, days[dayIndex]);
    setDrag({ ...drag, current });
  }

  function onPointerUp(dayIndex: number) {
    if (!drag || drag.dayIndex !== dayIndex) return;
    const day = days[dayIndex];
    const range = dragSelection(drag.anchor, drag.current, { dayMinutes: day.minutes });
    setDrag(null);
    if (!range) return;
    const raw = {
      start: minuteToIso(day, range.startMinute),
      end: minuteToIso(day, range.endMinute),
    };
    startTransition(async () => {
      const result = await addAvailabilityAction(raw);
      if (result.status === "saved")
        setMessage({ kind: "ok", text: savedText(result.mergedCount) });
      else if (result.status === "invalid")
        setMessage({ kind: "error", text: Object.values(result.errors).join(" ") });
      else setMessage({ kind: "error", text: "Sign in again to save availability." });
    });
  }

  function remove(id: string) {
    const form = new FormData();
    form.set("id", id);
    startTransition(async () => {
      await removeAvailabilityAction(form);
      setMessage({ kind: "ok", text: "Availability removed." });
    });
  }

  const preview = drag
    ? dragSelection(drag.anchor, drag.current, { dayMinutes: days[drag.dayIndex].minutes })
    : null;
  const first = new Date(days[0].startMs);
  const last = new Date(days[6].startMs);
  const weekLabel = `${first.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${last.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 id="h-calendar" className={`${cardTitle} mr-auto`}>
          {weekLabel}
        </h2>
        <button type="button" className={button} onClick={() => shiftWeek(-1)}>
          ‹ Prev
        </button>
        <button
          type="button"
          className={button}
          onClick={() => setWeekStart(startOfLocalWeek(new Date()))}
        >
          This week
        </button>
        <button type="button" className={button} onClick={() => shiftWeek(1)}>
          Next ›
        </button>
      </div>
      <p className="mb-2 text-xs text-ops-muted">
        Drag down a day to add when you can work. Times move by the minute and snap to the hour and
        half hour. Striped blocks are shifts you&apos;re signed up for. Times are in your local time
        zone.
      </p>
      {message?.kind === "error" && (
        <p role="alert" className={banner}>
          {message.text}
        </p>
      )}
      <p role="status" className="mb-2 min-h-4 text-xs text-ops-muted">
        {pending ? "Saving…" : message?.kind === "ok" ? message.text : ""}
      </p>

      <div className="overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-[48px_repeat(7,minmax(0,1fr))] border-b border-ops-line pb-1">
            <span />
            {days.map((day) => {
              const date = new Date(day.startMs);
              const isToday = day.startMs === todayMs;
              return (
                <span
                  key={day.startMs}
                  className={`text-center text-xs ${isToday ? "font-bold text-ops-blue" : "text-ops-muted"}`}
                >
                  {date.toLocaleDateString(undefined, { weekday: "short" })}{" "}
                  <span className="tabular-nums">{day.date}</span>
                </span>
              );
            })}
          </div>

          <div
            ref={setScroller}
            className="h-[560px] overflow-y-auto"
            data-testid="calendar-scroll"
          >
            <div
              className="relative grid grid-cols-[48px_repeat(7,minmax(0,1fr))]"
              style={{ height: 1440 * PX_PER_MINUTE }}
            >
              <div className="relative">
                {HOURS.map((h) => (
                  <span
                    key={h}
                    className="absolute right-1.5 -translate-y-1/2 text-[10px] text-ops-muted tabular-nums"
                    style={{ top: h * 60 * PX_PER_MINUTE }}
                  >
                    {h === 0 ? "" : minuteLabel(h * 60)}
                  </span>
                ))}
              </div>

              {days.map((day, dayIndex) => {
                const segments = daySegments(windows, day.startMs, day.endMs);
                const nowMinute =
                  now >= day.startMs && now < day.endMs ? (now - day.startMs) / 60_000 : null;
                return (
                  <div
                    key={day.startMs}
                    data-day={dayIndex}
                    className="relative cursor-crosshair touch-none border-l border-ops-line select-none"
                    style={{
                      height: day.minutes * PX_PER_MINUTE,
                      backgroundImage: `repeating-linear-gradient(to bottom, var(--ops-line) 0 1px, transparent 1px ${30 * PX_PER_MINUTE}px, color-mix(in srgb, var(--ops-line) 45%, transparent) ${30 * PX_PER_MINUTE}px ${30 * PX_PER_MINUTE + 1}px, transparent ${30 * PX_PER_MINUTE + 1}px ${60 * PX_PER_MINUTE}px)`,
                    }}
                    onPointerDown={(e) => onPointerDown(e, dayIndex)}
                    onPointerMove={(e) => onPointerMove(e, dayIndex)}
                    onPointerUp={() => onPointerUp(dayIndex)}
                    onPointerCancel={() => setDrag(null)}
                  >
                    {segments.map((s) => (
                      <div
                        key={s.id}
                        data-window-block={s.id}
                        className={`absolute inset-x-1 overflow-hidden border-l-4 border-ops-grn-ink bg-ops-grn px-1.5 py-0.5 text-[11px] leading-tight text-ops-grn-ink ${s.continuesBefore ? "rounded-b-md" : s.continuesAfter ? "rounded-t-md" : "rounded-md"}`}
                        style={{
                          top: s.startMinute * PX_PER_MINUTE,
                          height: Math.max((s.endMinute - s.startMinute) * PX_PER_MINUTE, 14),
                        }}
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <span className="font-semibold tabular-nums">
                          {s.continuesBefore ? "…" : minuteLabel(s.startMinute)}–
                          {s.continuesAfter ? "…" : minuteLabel(s.endMinute)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${minuteLabel(s.startMinute)} to ${minuteLabel(s.endMinute)}`}
                          className="absolute top-0 right-0.5 px-1 text-sm leading-none font-bold opacity-70 hover:opacity-100"
                          disabled={pending}
                          onClick={() => remove(s.id)}
                        >
                          ×
                        </button>
                      </div>
                    ))}

                    <OccupiedBlocks
                      shifts={occupied}
                      dayStartMs={day.startMs}
                      dayEndMs={day.endMs}
                      pxPerMinute={PX_PER_MINUTE}
                    />

                    {preview && drag?.dayIndex === dayIndex && (
                      <div
                        className="pointer-events-none absolute inset-x-1 rounded-md border-2 border-ops-blue bg-ops-blue/15 px-1.5 py-0.5 text-[11px] font-semibold text-ops-blue tabular-nums"
                        style={{
                          top: preview.startMinute * PX_PER_MINUTE,
                          height: (preview.endMinute - preview.startMinute) * PX_PER_MINUTE,
                        }}
                      >
                        {minuteLabel(preview.startMinute)} – {minuteLabel(preview.endMinute)}
                        <span className="font-normal"> · {durationLabel(preview)}</span>
                      </div>
                    )}

                    {nowMinute !== null && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 h-0.5 bg-alarm"
                        style={{ top: nowMinute * PX_PER_MINUTE }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
