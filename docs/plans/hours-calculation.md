# Plan: Hours Calculation (domain function)

## Context

The PRD says a volunteer "sees their shifts and hours", but it has no rules for hours and no check-in or check-out data. Nothing in `src/lib/domain/`, `src/lib/repositories/`, or `tests/` models attendance yet. This plan adds a pure domain function that totals a volunteer's confirmed service time from their check-in and check-out records. It is built test-first in `src/lib/domain/service-hours.ts`.

Decisions made by the user (2026-12-06):
- **Confirmed:** each record has a `confirmed: boolean` that an organizer sets. Only records that are confirmed and complete (they have a check-out) count.
- **Clamping:** only the time inside the shift's half-open window `[start, end)` counts. Arriving early or staying late adds nothing.
- **Cancelled shifts:** records on a cancelled shift are ignored, which matches the PRD conflict rule.
- **Units:** the domain returns whole minutes as an integer. The UI formats them as hours later.

Defaults proposed in this plan (they need the user's approval):
- **Overlapping records** for the same volunteer are merged before totalling, so a duplicate or overlapping record never double-counts time.
- **Flooring** happens once, on the merged total in milliseconds, not per record. Leftover seconds from different records can then add up to a minute.
- **Assignment** isn't checked. A confirmed record counts even if the volunteer isn't in `assignedVolunteerIds`, because the organizer's confirmation is the source of truth for attendance.
- A record whose `shiftId` matches no known shift is ignored, since there is no window to clamp it to.
- Records that belong to other volunteers are ignored.

Out of scope: a repository for attendance records, seed data, the volunteer hours UI, check-in and check-out actions, boundary validation, and new dependencies.

## Design: `src/lib/domain/attendance.ts` + `src/lib/domain/service-hours.ts`

```ts
// attendance.ts
/** One check-in/check-out for a volunteer on a shift. Times are ISO 8601 UTC; checkOut is null while still on shift. */
export type AttendanceRecord = {
  readonly id: string;
  readonly volunteerId: string;
  readonly shiftId: string;
  readonly checkIn: string;
  readonly checkOut: string | null;
  readonly confirmed: boolean;
};

// service-hours.ts
/** Whole minutes of confirmed service for one volunteer: confirmed, complete records on non-cancelled shifts, clamped to each shift's [start, end), overlaps merged, floored once. */
export function confirmedServiceMinutes(
  volunteerId: string,
  records: readonly AttendanceRecord[],
  shifts: readonly Pick<Shift, "id" | "start" | "end" | "cancelled">[],
): number;
```

**Algorithm:**
1. Index shifts by `id`.
2. Keep only records that match all of these: the record's `volunteerId` is the given one, `confirmed` is true, `checkOut` isn't null, the shift exists, and the shift isn't cancelled.
3. Clamp each record to `[max(checkIn, shift.start), min(checkOut, shift.end))` in epoch milliseconds (`Date.parse`, never local time). Drop empty intervals where end ≤ start.
4. Sort the intervals by start, then merge the ones that overlap. Intervals that only touch (half-open) add up the same either way.
5. Sum the lengths and return `Math.floor(totalMs / 60_000)`.

The function doesn't mutate its input. It follows the conventions of `conflicts.ts`: named exports, `Pick<>` parameters, and doc comments that state assumptions.

**PRD update:** add a "Service hours rules" section and the attendance record fields to `docs/PRD.md`, so these decisions live in the source of truth.

## TDD steps

Tests go in `tests/unit/service-hours.test.ts`. Use a local `makeShift` and `makeRecord` builder with explicit "HH:MM" UTC times on one fixed day, as in `tests/unit/conflicts.test.ts`. Shift `s1` runs 13:00–15:00 unless a test says otherwise.

**`describe("confirmedServiceMinutes")`**
1. returns 0 when the volunteer has no records
2. counts a confirmed record exactly inside the shift (13:00–15:00 → 120)
3. counts a confirmed record within the shift (13:30–14:15 → 45)
4. ignores an unconfirmed record
5. ignores a record with no check-out yet
6. ignores records on a cancelled shift
7. ignores records that belong to other volunteers
8. ignores a record whose shift is unknown
9. clamps an early check-in to the shift start (12:30–14:00 → 60)
10. clamps a late check-out to the shift end (14:00–16:00 → 60)
11. clamps both ends when the record spans the whole shift (12:00–16:00 → 120)
12. counts 0 for a record entirely outside its shift window (15:00–16:00 → 0, half-open boundary)
13. sums records across several shifts (s1 60 + s2 90 → 150)
14. doesn't double-count a duplicate record (two identical 13:00–14:00 → 60)
15. merges overlapping records (13:00–14:00 and 13:30–14:30 → 90)
16. adds back-to-back records without a gap or overlap (13:00–14:00 and 14:00–15:00 → 120)
17. floors partial minutes once on the total (two records of 30 m 30 s on different shifts → 61, not 60)
18. floors a sub-minute total to 0 (00:00:59 of service → 0)
19. counts a confirmed record even if the volunteer isn't assigned to the shift
20. doesn't mutate its inputs (frozen inputs plus a `structuredClone` snapshot)

**Steps (commit messages from `/tdd-feature`, each ending with the Co-Authored-By line):**

0. **Docs:** commit this plan and the PRD "Service hours rules" section. Commit: `docs: add hours calculation plan and PRD rules`
1. **Red:** add the `AttendanceRecord` type (needed so the tests compile; it has no behavior) and the 20 tests. Run `npx vitest run tests/unit/service-hours.test.ts`. Confirm the failures come from the missing `confirmedServiceMinutes` export, not from a typo or config error. Commit: `test: add failing tests for hours calculation`
2. **Green:** write the minimum `confirmedServiceMinutes`. Run the file, then `npm test`. Commit: `feat: hours calculation`
3. **Refactor:** extract clamp and merge helpers if that reads better, keeping `npm test` green after each change. Commit `refactor: <what changed>`, or report "refactor skipped" with the reason.
4. **Docs:** update the CLAUDE.md status line (hours calculation domain is done; the UI and repository aren't started). Commit: `docs: update CLAUDE.md status for hours calculation`

## Files

- New: `src/lib/domain/attendance.ts`, `src/lib/domain/service-hours.ts`, `tests/unit/service-hours.test.ts`, `docs/plans/hours-calculation.md`
- Edited: `docs/PRD.md` (Service hours rules), `CLAUDE.md` (status line)
- Unchanged: `Shift`, repositories, seed, UI

## Verification

- `npx vitest run tests/unit/service-hours.test.ts` passes all 20 tests.
- `npm test` goes from 53 to 73 passing tests.
- `npx tsc --noEmit` and `npm run lint` are clean.
- `git log --oneline` shows the docs, test, feat, (refactor), and docs commits in order.
