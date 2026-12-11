# MCP demo: browser QA of `/shifts`

QA of the `/shifts` page in a real browser through the Playwright MCP server (`@playwright/mcp`, Microsoft Edge), run against the dev server at `http://localhost:3000` on 2026-12-07. No app code was changed.

Screenshot (375px wide, full page): [`session-logs/mcp-04-browser-view.png`](session-logs/mcp-04-browser-view.png)

## Setup note

The MCP server first failed with `Chromium distribution 'chrome' is not found`. Playwright MCP defaults to Google Chrome, which isn't installed on this machine. Fix: add `"--browser", "msedge"` to the `playwright` args in `.mcp.json` and reconnect with `/mcp`.

## What I checked

1. **Navigation.** Opened `/`, found the "View shifts" link, clicked it, and landed on `/shifts` (title "Shifts · Event Shift Scheduler").
2. **Data correctness.** For each row, read the displayed cells and the `data-status` attribute, then compared them with `src/lib/repositories/seed-shifts.ts` and the rules in `src/lib/domain/staffing-status.ts` (`assigned < minStaff` → understaffed, `assigned > maxStaff` → overstaffed, otherwise covered; `cancelled` overrides staffing).
3. **Time display.** Checked that UTC seed times are shown in the browser's local zone (UTC−5 during the test).
4. **Console.** Checked for errors and warnings on both pages.
5. **Phone width.** Resized to 375×812 and measured column widths, row heights, horizontal overflow, and whether each badge stays inside the viewport.

## What matched

| Shift | Seed assigned | Seed min–max | Expected | Displayed | Edge case covered |
|---|---|---|---|---|---|
| shift-setup | 1 | 3–5 | Understaffed | 1 · 3–5 · Understaffed ✅ | below min |
| shift-tickets | 2 | 2–4 | Covered | 2 · 2–4 · Covered ✅ | exactly min |
| shift-cleanup | 2 | 1–2 | Covered | 2 · 1–2 · Covered ✅ | exactly max |
| shift-sorting | 4 | 2–3 | Overstaffed | 4 · 2–3 · Overstaffed ✅ | above max |
| shift-delivery (cancelled) | 1 | 2–4 | Cancelled | 1 · 2–4 · Cancelled ✅ | cancelled overrides "understaffed" |

- All 5 badges, assigned counts, and min–max ranges match the seed data and the domain rules. The `data-status` attributes match too.
- Times convert correctly from UTC to local time. For example, `2026-12-05T13:00Z–15:00Z` shows as "Dec 5, 2026, 8:00 AM – 10:00 AM". Back-to-back shifts show matching end and start times.
- The cancelled row is greyed out and struck through. The badge itself is not struck through, so "Cancelled" stays readable.
- Every status has a text label, so status isn't shown by color alone.
- There were no console errors or warnings on `/` or `/shifts`.
- At 375px there's no horizontal scrolling: the table is 340px wide inside a 360px content area, and every badge is fully visible.

## Bugs and usability issues

No functional bugs were found. The data and status logic are correct. These are the usability issues, most important first.

### 1. Phone layout: the time column is squeezed into 5–6 lines per row (medium)
At 375px the Time column gets only about 51px, while "Assigned" takes 79px for a single digit. Each time range wraps into 5–6 lines ("Dec / 5, / 2026, / 8:00 / AM – / 10:00 AM"), so each row is about 157px tall and only about 4 shifts fit on a screen. Event slugs also break at the hyphen ("spring- / fair"). The table is usable, but it's hard to scan and the time ranges are hard to read.

**Suggested fix:** Below the `sm` breakpoint, render each shift as a stacked card instead of a table row: time and status badge on the first line, event and "2 assigned · needs 2–4" on the second. Alternatively, keep the table but add `whitespace-nowrap` to the time cell, split the date and time range onto two lines, and wrap the table in `overflow-x-auto`. Shorter headers would also help ("Assigned" → "Staff", "Needed (min–max)" → "Need").

### 2. No timezone shown with the times (medium)
Times are converted to the viewer's local zone, but the page doesn't say which zone that is. An organizer traveling, or a volunteer in another zone, could misread when a shift starts.

**Suggested fix:** Add the zone abbreviation to the formatted range (for example, `timeZoneName: "short"` in `formatShiftRange`, giving "8:00 AM – 10:00 AM EST"), or show a "Times shown in EST" note above the table.

### 3. Shifts have no visible name; the Event column shows raw slugs (low)
Rows can only be told apart by time. The Event column shows IDs like `spring-fair` and `food-drive`, not readable names. Two shifts at the same time in the same event would look identical.

**Suggested fix:** Show an event display name (from an event lookup, or by title-casing the slug as a stopgap). Once shifts have a label or role field, show it too. Until then, the shift `id` could appear in a muted second line.

### 4. Cancelled row text has low contrast (low)
The cancelled row uses `text-zinc-400` on white, roughly 2.6:1 contrast, which is below the WCAG AA minimum of 4.5:1 for small text. With the strikethrough added, the time is hard to read.

**Suggested fix:** Use `text-zinc-500` (about 4.8:1) or `text-zinc-600` and keep the strikethrough. The grey "Cancelled" badge already marks the state.

### 5. Home page is still the create-next-app template (low)
`/` shows "To get started, edit the page.tsx file", Vercel "Deploy Now" and "Documentation" links, and the Next.js logo. The "View shifts" link is the only app-specific content.

**Suggested fix:** Replace the template with a short landing page: the app name, one line on what it does, and a prominent link to `/shifts`, or redirect `/` to `/shifts` for now. Remove the Vercel and Next.js links.

### Not an app issue
- The floating Next.js dev-tools button ("N") covers part of the 4th row at phone width. It only appears in `next dev`, not in production builds.
- In desktop Edge, a 15px scrollbar takes up part of the 375px window, so the content area was 360px. Real phones use overlay scrollbars and get the full 375px, so the layout above is slightly pessimistic.
