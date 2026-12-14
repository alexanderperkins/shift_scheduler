# Plan: Volunteer signs up for and withdraws from a shift (issue #14)

## Context

Issue #14: *As a volunteer, I want to sign up for shifts and be blocked from overlapping ones so I never double-book myself.*

Acceptance criteria:
- [ ] Signing up creates a `ShiftAssignment` for the current user. There is no separate Signup table.
- [ ] Reuses `src/lib/domain/signup.ts`: blocked when the shift overlaps another of my shifts, is full, is cancelled, or I'm already on it. Back-to-back shifts are allowed.
- [ ] Two sign-ups at the same time can't go over `maxStaff` (a transaction, with a test).
- [ ] A volunteer can withdraw before the shift starts.

From the Definition of Done: failing tests are committed before the implementation, coverage of touched code is at least 70%, lint and tsc are clean, the role is checked on the server for every mutation, input is validated at the boundary, and the client gets only the fields it needs.

What exists today:
- `checkSignup(shifts, volunteerId, shiftId): SignupCheck` (pure, in `src/lib/domain/signup.ts`). Reasons: `unknown-shift`, `shift-cancelled`, `already-assigned`, `shift-full`, `overlap` (with `conflictingShiftIds`).
- `ShiftRepository` (in-memory and Prisma) has `listAll`, `listByEvent`, `get`, `create`, `update`, `setCancelled`. Nothing writes assignments yet.
- `ShiftAssignment` (`@@id([shiftId, userId])`) is already in `prisma/schema.prisma`. **No schema change or migration is needed.**
- `getCurrentUser()` returns a `CurrentUser { id, name, memberships: { orgId, role }[] }` stub. `canManageEvents` in `permissions.ts` checks organizer and admin roles against an org.
- `organizer-service.ts` sets the pattern this plan copies: injected deps, a role check against the org stored on the event, a discriminated `status` result, and Server Actions as thin wrappers.

Out of scope: browsing and filtering published events (#21), the full "My Shifts" page (#22), availability (#13), organizer assignment of volunteers, new dependencies, and Playwright.

## Design

### 1. Domain: withdraw rule and volunteer permission (pure)

**`src/lib/domain/withdraw.ts`** (new)

```ts
export type WithdrawBlockReason = "unknown-shift" | "not-assigned" | "shift-started";
export type WithdrawCheck =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: WithdrawBlockReason };

/** Applies the withdraw rules. `now` is an ISO 8601 UTC string, injected so tests are deterministic. */
export function checkWithdraw(shift: Shift | null, volunteerId: string, now: string): WithdrawCheck;
```

The checks run in this order: missing shift gives `unknown-shift`, a volunteer not on the shift gives `not-assigned`, and `Date.parse(now) >= Date.parse(shift.start)` gives `shift-started`. Comparing epoch milliseconds in UTC means no local-time arithmetic. Withdrawing from a **cancelled** shift that hasn't started is allowed (see Decisions).

**`src/lib/domain/permissions.ts`** (extend)

```ts
/** True when `user` has the VOLUNTEER role in `orgId`. Signed-out visitors (null) never do. */
export function canVolunteerIn(user: CurrentUser | null, orgId: string): boolean;
/** The org ids where the user is a volunteer. */
export function volunteerOrgIds(user: CurrentUser | null): string[];
```

**`src/lib/domain/signup.ts`** (extend, approved in review): `checkSignup(shifts, volunteerId, shiftId, now)` gains a required `now` (ISO 8601 UTC) and a new reason, `shift-started`, returned when `Date.parse(now) >= Date.parse(target.start)`. Check order becomes unknown → cancelled → **started** → already-assigned → full → overlap, so the facts about the shift itself still come first. The PRD's volunteer signup rules gain "Signup is blocked once the shift has started" in the same change.

### 2. Repository: atomic sign-up and withdraw on `ShiftRepository`

Both methods go on the existing `ShiftRepository`, because the in-memory store already keeps assignments on `Shift.assignedVolunteerIds` and the Prisma repository already maps `ShiftAssignment` rows:

```ts
/** Runs checkSignup at `now` and, only if it allows it, adds the assignment, as one atomic step. */
signUp(shiftId: string, volunteerId: string, now: string): Promise<SignupCheck>;
/** Runs checkWithdraw at `now` and, only if it allows it, removes the assignment, as one atomic step. */
withdraw(shiftId: string, volunteerId: string, now: string): Promise<WithdrawCheck>;
```

The check runs **inside** the repository so the read and the write can't be split by another request. The rules themselves stay in the pure domain functions, which the repository calls.

**In-memory:** read, `checkSignup`, and write run synchronously with no `await` in between, so two calls started together through `Promise.all` can't interleave. Each method returns the check, and the store changes only when the check allows it.

**Prisma:** both methods run in one interactive `$transaction`:
1. `SELECT id FROM "User" WHERE id = ${volunteerId} FOR UPDATE`. This queues all sign-ups by the **same volunteer**, which closes the race where they sign up for two overlapping shifts at once.
2. `SELECT id FROM "Shift" WHERE id = ${shiftId} FOR UPDATE`. This queues all sign-ups to the **same shift**, which closes the `maxStaff` race. A row count of 0 means `unknown-shift`.
3. Load the target shift and the volunteer's other shifts (`where: { assignments: { some: { userId } } }`) with the existing `include`, map them with `toShift`, and run `checkSignup`.
4. If the check allows it, `shiftAssignment.create({ data: { shiftId, userId } })`.

The locks are always taken User first, then Shift, so two transactions can't deadlock each other. Withdraw takes the same locks, loads the shift, runs `checkWithdraw`, and calls `shiftAssignment.delete({ where: { shiftId_userId } })`. The raw SQL uses Prisma's tagged-template `$executeRaw`, which is parameterized, so there is no string concatenation (A03). `ShiftRowSource` grows a `$transaction` slice with only the calls listed here, so the existing fake-based test style still works.

### 3. Service: `src/lib/volunteer/signup-service.ts` (new)

```ts
export type VolunteerDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly now: () => Date;            // injected clock
};

export type SignupResult =
  | { readonly status: "signed-up"; readonly shiftId: string }
  | { readonly status: "blocked"; readonly reason: Exclude<SignupBlockReason, "overlap"> }
  | { readonly status: "blocked"; readonly reason: "overlap"; readonly conflictingShiftIds: readonly string[] }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

export type WithdrawResult =
  | { readonly status: "withdrawn"; readonly shiftId: string }
  | { readonly status: "blocked"; readonly reason: "not-assigned" | "shift-started" }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

export function signUpForShift(deps: VolunteerDeps, shiftId: unknown): Promise<SignupResult>;
export function withdrawFromShift(deps: VolunteerDeps, shiftId: unknown): Promise<WithdrawResult>;
```

Server-side access check (A01), in this order:
1. A `shiftId` that isn't a non-empty string gives `not-found`. This is the boundary validation.
2. Load the shift and then its event. If either is missing, the result is `not-found`.
3. `canVolunteerIn(deps.user, event.orgId)` must be true, otherwise `forbidden`. The org comes from the **stored event**, never from the client. Signed-out users, organizers, org admins and volunteers of other orgs are all forbidden.
4. The volunteer id is **always `deps.user.id`**. No action accepts a volunteer id from the browser, so a volunteer can only sign up or withdraw themselves.
5. Call `shifts.signUp` / `shifts.withdraw` (both with `deps.now().toISOString()`) and map the check to the result.

A shift's org can't change (an event's org never changes, and neither does a shift's `eventId`), so checking access before the transaction leaves no time-of-check-to-time-of-use gap.

### 4. Server Actions: `src/app/volunteer/actions.ts` (new, `"use server"`)

```ts
export async function signUpAction(prev: SignupResult | null, formData: FormData): Promise<SignupResult>;
export async function withdrawAction(prev: WithdrawResult | null, formData: FormData): Promise<WithdrawResult>;
```

These are thin wrappers. They build the deps from `getCurrentUser()`, `getEventRepository()`, `getShiftRepository()` and `now: () => new Date()`, pass `formData.get("shiftId")` (still `unknown`), and on success call `revalidatePath("/volunteer", "layout")`, `revalidatePath("/shifts")` and `revalidatePath("/organizer", "layout")` so staffing counts refresh. The `(prev, formData)` signature fits `useActionState`.

### 5. UI: `/volunteer/shifts`

This is a minimal page whose controls #21 and #22 can reuse.

- **`src/lib/volunteer/volunteer-shift-rows.ts`** (pure): `volunteerShiftRows(shifts, events, volunteerId, now)` returns `{ shiftId, eventName, start, end, spotsLeft, mine, started }[]`, leaving out cancelled shifts and ordered by start then id. **It never returns `assignedVolunteerIds`**, so other volunteers' ids never reach the browser.
- **`src/lib/volunteer/signup-messages.ts`** (pure): maps each block reason to text, for example `overlap` → "This overlaps a shift you're already on." and `shift-started` → "This shift has already started."
- **`src/app/volunteer/shifts/page.tsx`** (Server Component, `force-dynamic`): `getCurrentUser()`. With no volunteer membership it shows a "volunteers only" notice and no controls. Otherwise it lists rows for the events in `volunteerOrgIds(user)`, showing local times (reusing `LocalTime`/`shift-time.ts`), spots left, and a "Signed up" badge.
- **`src/app/volunteer/shifts/signup-control.tsx`** (`"use client"`): a form with a hidden `shiftId` and `useActionState`. It shows **Sign up** (disabled when `spotsLeft === 0`) or **Withdraw** (disabled once `started`), plus the message for a blocked result. Disabled buttons are only a convenience; the server check above is what enforces the rules.
- Add a "Volunteer shifts" link on the home page.

## Testing: mocking the current user

Issue #11 replaces the internals of `getCurrentUser()` and removes `DEMO_USER_ROLE`, so **no new test sets `DEMO_USER_ROLE`**. Service tests pass `user` in the deps directly. Action and page tests mock the module:

```ts
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const { getCurrentUser } = await import("@/lib/auth/current-user");
vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-eli", "org-demo"));
```

Test users come from one helper, **`tests/helpers/users.ts`** (`volunteer(id, orgId)`, `organizer(id, orgId)`, `signedOut = null`). If #11 changes the user's shape, only this helper and `canVolunteerIn` need to change.

The clock is injected everywhere (`now` in deps, `now` string in domain/repository). Repositories are fresh in-memory instances built from `seedShifts`/`seedEvents` (or small local fixtures), with `DATABASE_URL` stubbed to `""` in action and page tests.

## TDD steps

Each slice is a **red commit** first: the tests plus stubs with the final signatures that `throw new Error("not implemented")`, so `tsc` and lint stay clean, and the tests fail for that reason. Then comes a **green commit**, and a refactor commit if one is worth making. All commits end with `(#14)`.

### Slice A: domain (`tests/unit/signup.test.ts`, `tests/unit/withdraw.test.ts`, `tests/unit/permissions.test.ts`)
`checkSignup` (existing tests pass a fixed `NOW` before the fixture day; new tests):
- blocks at exactly `start` and after it (`shift-started`)
- allows one millisecond before `start`
- reports cancelled before started, and started before already-assigned

`checkWithdraw`:
1. allows withdrawing from a shift they are on that hasn't started
2. allows withdrawing one millisecond before start
3. blocks at exactly `start` (`shift-started`), and after it
4. blocks when the volunteer isn't on the shift (`not-assigned`)
5. blocks for a missing shift (`unknown-shift`)
6. allows withdrawing from a cancelled shift that hasn't started
7. reports `not-assigned` before `shift-started`
8. does not mutate its input

`canVolunteerIn` / `volunteerOrgIds`:
9. true for a VOLUNTEER of that org
10. false for an ORGANIZER or ORG_ADMIN of that org (`it.each`), for a volunteer of another org, and for null
11. `volunteerOrgIds` lists only the volunteer orgs

Commits: `test: add failing tests for the started-shift signup block, checkWithdraw and canVolunteerIn (#14)` → `feat: block signup once a shift starts, add the withdraw rule and volunteer permission check (#14)` (with the PRD signup rule)

### Slice B: repositories
`tests/integration/in-memory-shift-repository.test.ts` (extend):
1. `signUp` adds the volunteer and returns `{ allowed: true }`, and `get` shows them assigned
2. `signUp` returns each `checkSignup` block (overlap with ids, full, cancelled, already-assigned, unknown) and changes nothing
3. `signUp` allows a back-to-back shift
4. **two sign-ups started together on a shift with one spot left: exactly one succeeds, one gets `shift-full`, and the count equals `maxStaff`**
5. **the same volunteer signing up for two overlapping shifts at once: exactly one succeeds**
6. `withdraw` removes the volunteer before start, and returns `shift-started` and changes nothing at or after start
7. returned shifts are copies (mutating one doesn't change the store)

`tests/integration/prisma-shift-repository.test.ts` (extend, with the fake client):
8. `signUp` runs in a transaction, locks User and then Shift with parameterized SQL **before** any read, and then creates the `ShiftAssignment`
9. a blocked `signUp` writes nothing
10. a lock row count of 0 gives `unknown-shift` without reading further
11. `withdraw` deletes by `shiftId_userId` only when allowed

`tests/integration/prisma-shift-repository.db.test.ts` (extend; opt-in with `TEST_DATABASE_URL`, using a shift created and cleaned up by the test):
12. **two sign-ups by different volunteers with `Promise.all` on a shift with one spot left: exactly one `ShiftAssignment` row exists afterward**
13. the same volunteer signing up for two overlapping shifts at once ends with exactly one assignment

Commits: `test: add failing tests for atomic signUp and withdraw in shift repositories (#14)` → `feat: add transactional signUp and withdraw to shift repositories (#14)`

### Slice C: service and Server Actions
`tests/integration/signup-service.test.ts`:
1. a volunteer of the shift's org signs up and gets `signed-up`
2. a volunteer can't go over `maxStaff`, gets `blocked/shift-full`, and nothing is written
3. overlap is blocked with `conflictingShiftIds`; back-to-back is allowed
4. cancelled and already-assigned shifts are blocked
5. **forbidden** for signed-out users, an organizer, an org admin, and a volunteer of another org (`it.each`), and nothing is written
6. `not-found` for a missing shift and for a non-string or empty `shiftId`
7. always signs up `user.id` (the input carries no volunteer id)
8. withdraw succeeds before start, gives `blocked/shift-started` at start using the injected clock, and gives `blocked/not-assigned` when not on the shift
9. withdraw is forbidden for anyone who isn't a volunteer of the org

`tests/integration/volunteer-actions.test.ts` (mocks `getCurrentUser` and `next/cache`):
10. `signUpAction` signs up the mocked volunteer from `formData` and revalidates
11. a blocked or forbidden result revalidates nothing and leaves the repository unchanged
12. `withdrawAction` removes the mocked volunteer
13. a `shiftId` missing from the form gives `not-found`

Commits: `test: add failing tests for the volunteer signup service and actions (#14)` → `feat: add the volunteer signup service and Server Actions (#14)`

### Slice D: UI
`tests/unit/volunteer-shift-rows.test.ts`:
1. computes `spotsLeft` and `mine`, and sets `started` from `now`
2. leaves out cancelled shifts and orders by start then id
3. its output has no `assignedVolunteerIds` field

`tests/unit/signup-messages.test.ts`:
4. every block reason has a non-empty message (`it.each` over all reasons)

`tests/integration/volunteer-shifts-page.test.tsx` (`renderToStaticMarkup(await Page())`, with `getCurrentUser` mocked):
5. a volunteer sees their org's shifts, with Sign up on open shifts and Withdraw on their own
6. a full shift's Sign up button is disabled, and a started shift's Withdraw button is disabled
7. other volunteers' ids are not in the HTML
8. an organizer or a signed-out user sees the "volunteers only" notice and no forms

Commits: `test: add failing tests for the volunteer shifts page (#14)` → `feat: add the volunteer shifts page with sign-up and withdraw (#14)`

### Wrap-up
- `docs: update CLAUDE.md status and PRD for volunteer signup and withdraw (#14)`: add a "Volunteer withdraw rules" section to the PRD (the withdraw rules above) and update the CLAUDE.md status line.

## Dependencies on #11 and #12

| Depends on | What | Impact on this plan |
|---|---|---|
| **#11 (Auth.js)** | Replaces the internals of `getCurrentUser()` and removes `DEMO_USER_ROLE`. | New tests mock the module and never set `DEMO_USER_ROLE`. Manual testing of `/volunteer/shifts` still uses `DEMO_USER_ROLE=VOLUNTEER` until #11 merges. |
| **#11** | Its acceptance criteria say `getCurrentUser()` returns `{ id, orgId, role }`. | **Settled:** the #11 branch keeps `memberships` and adds `orgId` and `role` alongside it, so `canVolunteerIn` is built on `memberships`. Test users still come from `tests/helpers/users.ts`. Existing code that sets `DEMO_USER_ROLE` (`organizer-actions.test.ts`) is #11's to update. |
| **#11** | Auth.js creates `User` rows with cuid ids. | The Prisma `signUp` needs a real `User` row: the `FOR UPDATE` lock and the `ShiftAssignment` FK. Seeded `vol-*` users cover this until then. A signed-in user without a `User` row can't happen after #11. |
| **#11** | Signed-out redirect to sign-in. | Until then the page shows a notice for signed-out users, and the actions return `forbidden`. |
| **#12 (`requireRole`)** | `requireRole(orgId, roles)` reads Membership and throws 403. | `requireRole` may replace `canVolunteerIn` (a note says so in `permissions.ts`). When it lands, the service's step 3 calls `requireRole(event.orgId, ["VOLUNTEER"])` and maps the 403 to `forbidden`. The service tests stay the same. Agree with your partner whether `canVolunteerIn` stays or moves into #12's helper, so there aren't two role checks. |
| **#21 / #22** | Published-event browsing and "My Shifts". | They should reuse `SignupControl` and `volunteerShiftRows`. `/volunteer/shifts` may be absorbed later. |

## Decisions

1. **Atomic check and write inside the repository**, with row locks (User, then Shift), not Serializable isolation with retries. Retries would need their own loop and tests. Locks are simpler and cover both the `maxStaff` race and the same-volunteer overlap race.
2. **Methods go on `ShiftRepository`**, not a new `AssignmentRepository`, because both stores already hold assignments with the shift.
3. **Withdraw is allowed from a cancelled shift** that hasn't started, so the volunteer's list stays accurate if it's restored.
4. **Withdrawal at exactly `start` is blocked**, matching the half-open `[start, end)` model.
5. **Only the VOLUNTEER role signs up.** Organizers and admins of the org are forbidden: they assign people through the organizer flow, which warns instead of blocking (PRD story 3).
6. **`forbidden` vs `not-found`** follows the organizer service: unknown shift → `not-found`, known shift in an org you don't volunteer for → `forbidden`.
7. **The client receives** only the result status, the block reason, and (for overlap) the ids of the volunteer's *own* conflicting shifts.

## Review answers (2026-12-13)

1. **Signup once a shift has started: blocked.** Added to `checkSignup` with tests, and to the PRD's volunteer signup rules in the same commit.
2. **Draft or unpublished events: out of scope for #14.** Browsing published events is #21's job. The PR lists this as a follow-up.
3. **Race tests:** the opt-in Postgres tests behind `TEST_DATABASE_URL` are enough. CI gets no Neon branch.

## Notes from implementation

- `SignupResult`'s `blocked` reasons leave out `unknown-shift` as well as treating `overlap` separately: an unknown shift is reported as `not-found`.
- The client control uses one `useActionState` whose wrapper picks the action from a hidden `intent` field, so only the latest result's message shows.

## For the PR

- **Follow-up (#21):** draft or unpublished events are not filtered. `OrgEvent` has no `status` yet, so a volunteer could sign up for a shift in a draft event by posting its id.
- **#11:** this branch builds `canVolunteerIn` on `memberships`, which #11 keeps. `organizer-actions.test.ts` still sets `DEMO_USER_ROLE` and is #11's to update.
- **#12:** `requireRole` may replace `canVolunteerIn`; the service tests stay the same.
- **Race tests:** `prisma-shift-repository.db.test.ts` runs only with `TEST_DATABASE_URL` (opt-in by agreement; not in CI).

## Verification

- `npx vitest run` on each new or extended file in its slice: red after the test commit, green after the feat commit.
- `npm test` all green, and `npm run test:coverage` shows at least 70% on the touched files.
- `npx tsc --noEmit` and `npm run lint` clean.
- Opt-in: `TEST_DATABASE_URL=… npx vitest run tests/integration/prisma-shift-repository.db.test.ts`.
- Manual (in-memory, `DEMO_USER_ROLE=VOLUNTEER` until #11): as `vol-ana`, sign up for `shift-cleanup` and see "full"; sign up for `shift-info-booth` and see the overlap with `shift-tickets`; every seed shift is in the past (2026-12-05/06), so withdrawing from one shows "already started". To test a real withdrawal, create a future shift at `/organizer` (default role), then switch to `VOLUNTEER`, sign up, withdraw, and confirm the count changes on `/shifts` and `/organizer`.
