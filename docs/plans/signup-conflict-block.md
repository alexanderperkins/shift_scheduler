# Plan: Signup Conflict Block (domain function)

## Context

The request is to block a volunteer from signing up for a shift that overlaps a shift they are already assigned to. The PRD had no volunteer self-signup (organizers assign volunteers), and user story 3 only *warns* organizers about double-booking. Related code today:
- `src/lib/domain/conflicts.ts` has `shiftsOverlap` (half-open `[start, end)`, epoch ms) and `findConflicts`.
- `src/lib/repositories/shift-repository.ts` is read-only (`listAll`). There is no mutation path.

Decisions made by the user (2026-12-06):
- **PRD fit:** add a new user story and a "Volunteer signup rules" section to the PRD. Organizer assignment keeps the existing warn-only behavior (story 3 is unchanged).
- **Scope:** a domain function only, with unit tests. The repository method, Server Action, and UI come in a later session with their own plan.
- **Extra block rules:** besides overlap, signup is rejected for an unknown shift, a cancelled shift, a shift the volunteer is already on, and a full shift.

Out of scope: repository changes, a Server Action, UI, seed changes, auth/role checks, and new dependencies.

## PRD additions

User story 6: *As a volunteer, I can sign up for an open shift, and I am blocked if it overlaps a shift I am already on, so I never double-book myself.*

Volunteer signup rules:
- Signup is blocked if the shift does not exist or is cancelled
- Signup is blocked if the volunteer is already assigned to the shift
- Signup is blocked if the shift is full (assigned is at least maxStaff)
- Signup is blocked if the shift overlaps another non-cancelled shift the volunteer is assigned to, in any event
- Back-to-back shifts do not block signup
- Organizer assignment is not blocked; organizers are warned instead (story 3)

## Design: `src/lib/domain/signup.ts`

Follow the patterns in `conflicts.ts` and `staffing-status.ts`: named exports, `import type`, explicit return types, one-line doc comments, and no mutation.

```ts
export type SignupBlockReason =
  | "unknown-shift"
  | "shift-cancelled"
  | "already-assigned"
  | "shift-full"
  | "overlap";

export type SignupCheck =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: Exclude<SignupBlockReason, "overlap"> }
  | { readonly allowed: false; readonly reason: "overlap"; readonly conflictingShiftIds: readonly string[] };

/** Applies the PRD volunteer signup rules to signing `volunteerId` up for `shiftId`. Assumes valid shifts (validated at the boundary). */
export function checkSignup(shifts: readonly Shift[], volunteerId: string, shiftId: string): SignupCheck;
```

**Algorithm:** check the rules in this order and return the first one that fails:
1. Find the target by `id`. If it's missing, return `unknown-shift`.
2. If the target is cancelled, return `shift-cancelled`.
3. If `assignedVolunteerIds` already includes the volunteer, return `already-assigned`.
4. If `assignedVolunteerIds.length >= maxStaff`, return `shift-full`.
5. Collect the other shifts (`id !== shiftId`) that are not cancelled, list the volunteer, and `shiftsOverlap` the target, in any event. If there are any, return `overlap` with their IDs ordered by start, then id.
6. Otherwise return `{ allowed: true }`.

Reuse `shiftsOverlap` from `conflicts.ts`. Don't duplicate the interval rule.

## Decisions

Choices not stated in the PRD or in the user's answers:
1. **Name and location:** `checkSignup` in a new `src/lib/domain/signup.ts`. Tests go in `tests/unit/signup.test.ts`.
2. **Return shape:** a discriminated union on `allowed`, with a string-literal `reason`. Only `overlap` carries `conflictingShiftIds`, so the later UI can name the clashing shifts.
3. **Check order** when several rules fail: unknown → cancelled → already-assigned → full → overlap. The rules about the shift come first, then the volunteer's other shifts. "Already assigned" comes before "full" so a volunteer already on a full shift gets the accurate reason.
4. **Full** means `assignedVolunteerIds.length >= maxStaff`. This counts the same way `staffingStatus` does. An overstaffed shift is full, and so is any shift with `maxStaff: 0`.
5. **Overlap is cross-event:** `eventId` is ignored, matching the conflict-detection decision.
6. **Conflicting IDs** are all overlapping shifts, not only the first, ordered by start then id for determinism.
7. **Not checked here:** the target's own existing overlaps for other volunteers, past or future timing, and role or ownership. Role checks belong at the server boundary in a later session.
8. **PRD wording:** user story 6 and the "Volunteer signup rules" section above. They are added to `docs/PRD.md` in the plan commit.

## TDD steps

Use a local `makeShift(id, start, end, volunteerIds, overrides?)` builder on one fixed UTC day, like `tests/unit/conflicts.test.ts`. The volunteer under test is `"vol-a"`.

**`describe("checkSignup")`: allowed**
1. allows signup when the volunteer has no other shifts
2. allows signup for a shift that starts exactly when another of theirs ends, and one that ends exactly when another starts (`it.each`)
3. allows signup when the only overlapping shift they are on is cancelled
4. allows signup when a different volunteer is on an overlapping shift
5. allows signup when one spot is left (assigned = maxStaff − 1)

**Blocked: overlap**
6. blocks signup for a shift that overlaps one they are on, and returns that shift's id
7. blocks signup for a one-minute overlap
8. blocks signup when the new shift is fully inside theirs, and when theirs is fully inside the new one (`it.each`)
9. blocks signup for a shift with an identical interval
10. blocks signup for an overlapping shift in a different event
11. lists every conflicting shift id, ordered by start then id, whatever the input order

**Blocked: other rules**
12. blocks signup for an unknown shift id
13. blocks signup for a cancelled shift
14. blocks signup when the volunteer is already assigned to the shift
15. blocks signup when the shift is exactly at maxStaff
16. blocks signup when the shift is already overstaffed
17. blocks signup when maxStaff is 0

**Precedence and purity**
18. reports cancelled before already-assigned or full
19. reports already-assigned before full
20. reports full before overlap
21. does not mutate its input (frozen input plus a `structuredClone` snapshot)

That is 21 behaviors and 23 test runs (the two `it.each` cases run twice).

Commits, following the `/tdd-feature` skill:
1. `docs: add signup conflict block plan` (this file plus the PRD additions)
2. `test: add failing tests for signup conflict block` (a stub `signup.ts` that throws `not implemented`, plus the tests)
3. `feat: signup conflict block`
4. `refactor: …` if anything is worth changing
5. `docs: update CLAUDE.md status for signup conflict block`

## Verification

- `npx vitest run tests/unit/signup.test.ts`: all 23 pass.
- `npm test`: 73 tests before, 96 after, all passing.
- `npx tsc --noEmit` and `npm run lint` are clean.
- Manual check against `seedShifts`:
  - `checkSignup(seedShifts, "vol-ana", "shift-cleanup")` returns `shift-full` (2 of 2), even though it is back-to-back with tickets.
  - `checkSignup(seedShifts, "vol-eli", "shift-tickets")` is allowed (2 of 4, and vol-eli's shifts are on another day).
  - `checkSignup(seedShifts, "vol-eli", "shift-delivery")` returns `shift-cancelled`.
  - `checkSignup(seedShifts, "vol-ben", "shift-sorting")` returns `already-assigned`.
