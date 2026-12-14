# Plan: Volunteer My Shifts page (issue #22)

## Context

Issue #22: *As a volunteer, I want to see my upcoming and past shifts so I know when to show up.* (PRD story 4.)

Acceptance criteria:
- [ ] Lists only my assignments, upcoming first, with event name, time and address
- [ ] Past shifts show hours status (pending / confirmed)
- [ ] Another volunteer's shifts are never returned (test)
- [ ] Playwright E2E: sign up → appears in My shifts → withdraw. **Follow-up, not in this PR** (see Decision 4).

From the Definition of Done: failing tests are committed before the implementation (red → green → refactor visible in git history), coverage of touched code is at least 70%, lint and tsc are clean, the role is checked on the server, input is validated at the boundary, and the client gets only the fields it needs.

This branch builds on #14's branch and has `main` merged in (Auth.js sign-in #11, home page #32, availability #13). What it reuses instead of duplicating:
- `getCurrentUser()` (`src/lib/auth/current-user.ts`). Since #11 it reads the Auth.js session (`getSessionUserId()` in `src/lib/auth/session.ts`) and loads memberships fresh through `UserRepository`, returning `{ id, name, memberships, orgId, role }`.
- `volunteerOrgIds(user)` and `canVolunteerIn(user, orgId)` (`src/lib/domain/permissions.ts`) for the role check.
- `byStartThenId` (`src/lib/domain/conflicts.ts`) for ordering, as `volunteerShiftRows` does.
- `LocalTime` (`src/app/organizer/_components/local-time.tsx`) to show day and time in the viewer's zone.
- The `/volunteer/shifts` page and its `signUpAction` / `withdrawAction`. My Shifts is **read-only**: withdrawing stays on `/volunteer/shifts`, so no new mutation and no new Server Action. `actions.ts` already calls `revalidatePath("/volunteer", "layout")`, which also refreshes `/volunteer/my-shifts`.
- `MY_SHIFTS_PATH` in `src/lib/routes.ts`. #32 added it as a placeholder (`"/shifts"`, "until My Shifts (#22) lands"), and the top nav (`SiteNav`) and the home page's "My upcoming shifts" card already link to it. This issue points it at `/volunteer/my-shifts`.
- `tests/helpers/users.ts` (`volunteer`, `organizer`, `orgAdmin`, `signedOut`; since the merge they also set `orgId` and `role`) and the `vi.mock("@/lib/auth/current-user")` pattern from `tests/integration/volunteer-shifts-page.test.tsx`. No test sets `DEMO_USER_ROLE` (#11 removed it).
- The service shape of `src/lib/organizer/dashboard-service.ts`: injected deps, a role check, a `{ status: "ok" } | { status: "forbidden" }` result.
- The signed-out handling of `/` and `/availability`: the page itself redirects to `/signin?callbackUrl=…`.

What does not exist yet, and matters here:
- **Attendance.** `AttendanceRecord` (`src/lib/domain/attendance.ts`) and `serviceMinutes` exist, but there is no attendance table, no repository, and no check-in flow. That is #18 (partner's issue). See Decision 1.
- **A per-volunteer shift query.** `ShiftRepository` has `listAll` and `listByEvent` only. The Prisma `signUp` transaction already queries `where: { assignments: { some: { userId } } }`, so the query is known.
- **Past demo shifts.** Since #32 the seed shifts are on April 17–18, 2027, so all of them are upcoming today. The attendance seed sits on those shifts. Tests move the clock past them; in the demo, the Past section stays empty until then. The shared shift seed is not changed here, because many tests count its shifts.

No schema change or migration.

Out of scope: check-in/out and confirming hours, and the Prisma attendance table (#18), browsing published events (#21), the home page's own "My upcoming shifts" card (#32, unchanged apart from where its link points), withdrawing from this page, and Playwright (follow-up PR).

## Design

### 1. Domain: `src/lib/domain/my-shifts.ts` (new, pure)

```ts
export type HoursStatus = "pending" | "confirmed";
export type ShiftTiming = "upcoming" | "past";

/** What My Shifts shows for one shift. No staffing counts and no other volunteers' ids. */
export type MyShiftRow = {
  readonly shiftId: string;
  readonly eventName: string;
  readonly address: string | null;
  readonly start: string;
  readonly end: string;
  readonly cancelled: boolean;
  readonly timing: ShiftTiming;
  /** Set only for past, non-cancelled shifts. */
  readonly hoursStatus: HoursStatus | null;
};

/**
 * The rows for `volunteerId`: only shifts they are assigned to whose event is in `events`.
 * Upcoming first (soonest first), then past (most recent first). `now` is ISO 8601 UTC.
 */
export function myShiftRows(input: {
  readonly shifts: readonly Shift[];
  readonly events: readonly OrgEvent[];
  readonly attendance: readonly AttendanceRecord[];
  readonly volunteerId: string;
  readonly now: string;
}): MyShiftRow[];
```

Rules:
- A shift is listed only when `assignedVolunteerIds` includes `volunteerId` **and** its event is in `events`. The function filters on its own, even though the repository already did, so the guarantee is tested at the pure layer too.
- `timing` is `"past"` once the shift has ended: `Date.parse(now) >= Date.parse(end)` (half-open `[start, end)`). Otherwise `"upcoming"`, including a shift in progress.
- Order: upcoming by `byStartThenId`; past by start descending, then id.
- `hoursStatus` for a past, non-cancelled shift is `"confirmed"` when the volunteer has a record on that shift with `confirmed`, a `checkIn` and a `checkOut` (the PRD's "counts" rule), else `"pending"`. Records of other volunteers are ignored. Upcoming and cancelled shifts get `null`.
- Cancelled shifts I am on are listed with `cancelled: true`; the page shows a "Cancelled" badge.
- Only the fields above leave the function: no `assignedVolunteerIds`, `minStaff`, `maxStaff` or spots.

Unit tests (`tests/unit/my-shifts.test.ts`), named by behavior:
- lists only shifts the volunteer is assigned to; another volunteer's shifts never appear
- skips shifts whose event isn't given
- carries event name and address; address can be null
- lists upcoming before past, upcoming soonest first, past most recent first, ties by id
- a shift ending exactly at `now` is past; one in progress is upcoming
- a past shift with a confirmed record that has check-in and check-out is confirmed
- a past shift with no record, an unconfirmed record, or a record with no check-out is pending
- another volunteer's confirmed record doesn't confirm mine
- upcoming shifts have no hours status
- a cancelled shift is listed with `cancelled: true` and no hours status
- returns no other volunteers' ids (the row has exactly the documented keys)
- doesn't mutate its inputs

### 2. Repository: `ShiftRepository.listByVolunteer` (extend)

```ts
/** Shifts `volunteerId` is assigned to, including cancelled ones, ordered by start time then id. */
listByVolunteer(volunteerId: string): Promise<Shift[]>;
```

- **In-memory:** filter the store by `assignedVolunteerIds.includes(volunteerId)`, sort with the existing order, return copies.
- **Prisma:** `db.shift.findMany({ where: { assignments: { some: { userId: volunteerId } } }, orderBy: order, include })`. The filter is in the query, so other volunteers' shifts never leave the database. The `signUp` transaction uses the same `where` (pull it into a small helper).

The returned `Shift` still carries `assignedVolunteerIds` (the domain type needs it). It never reaches the client: `myShiftRows` drops it.

Tests: add cases to `tests/integration/in-memory-shift-repository.test.ts` and `tests/integration/prisma-shift-repository.test.ts` (fake client: asserts the `where` passed and the mapping), including "returns nothing for a volunteer with no assignments" and "never returns a shift the volunteer isn't on".

### 3. Attendance source: `AttendanceRepository` (read-only interface, in-memory only)

```ts
// src/lib/repositories/attendance-repository.ts
export interface AttendanceRepository {
  /** One volunteer's attendance records, ordered by check-in then id. */
  listByVolunteer(volunteerId: string): Promise<AttendanceRecord[]>;
}
```

- `createInMemoryAttendanceRepository(records)` in `in-memory-attendance-repository.ts`, plus `seed-attendance.ts`: a confirmed record for vol-ana on `shift-setup` and an unconfirmed one for vol-ana on `shift-tickets`, so tests (and the demo, after April 2027) show both statuses.
- `getAttendanceRepository()` in `src/lib/repositories/index.ts` returns the in-memory one **in every mode** for now. **#18 adds the Prisma `Attendance` model, migration and Prisma implementation behind this interface** (and the writes: check-in/out and confirm). Until then, with a database, every past shift shows "Pending", which is accurate: nobody can confirm hours yet.

Tests: `tests/integration/in-memory-attendance-repository.test.ts` (filters by volunteer, orders, returns copies), and a case in the repository-selection tests that `getAttendanceRepository()` works without `DATABASE_URL`.

### 4. Service: `src/lib/volunteer/my-shifts-service.ts` (new)

```ts
export type MyShiftsDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly attendance: AttendanceRepository;
  readonly now: () => Date;
};

export type MyShiftsResult =
  | { readonly status: "ok"; readonly rows: MyShiftRow[] }
  | { readonly status: "forbidden" };

export async function loadMyShifts(deps: MyShiftsDeps): Promise<MyShiftsResult>;
```

1. `const orgIds = volunteerOrgIds(deps.user)`. Signed out, or no VOLUNTEER membership → `forbidden`. Organizers and org admins who aren't volunteers are forbidden (they have the dashboard).
2. `shifts.listByVolunteer(user.id)`: always the current user's id, never anything from the request. The page takes no params, so there is no input to validate.
3. Load each distinct `eventId` with `events.get`, and keep only events whose org the user volunteers in (`canVolunteerIn`). A shift in an org where the user is no longer a volunteer is not shown.
4. `attendance.listByVolunteer(user.id)`.
5. `myShiftRows({ shifts, events, attendance, volunteerId: user.id, now: deps.now().toISOString() })`.

Integration tests (`tests/integration/my-shifts-service.test.ts`, in-memory repositories, fixed clock, users from `tests/helpers/users.ts`):
- signed out, organizer and org admin are forbidden
- a volunteer gets only their own assignments; **another volunteer's shifts are never returned** (a shift shared by both appears for each, without the other's id)
- a volunteer with no assignments gets an empty list
- shifts in an org where the user isn't a volunteer are left out
- past shifts show pending / confirmed from the attendance repository
- a sign-up through `signUpForShift` then shows the shift; `withdrawFromShift` then removes it (the E2E story at the service level until the Playwright follow-up)

### 5. Page: `src/app/volunteer/my-shifts/page.tsx` (new Server Component)

- `export const dynamic = "force-dynamic"`, metadata title "My shifts · Event Shift Scheduler".
- Signed out → `redirect("/signin?callbackUrl=%2Fvolunteer%2Fmy-shifts")`, like `/` and `/availability`.
- Builds deps from `getCurrentUser()`, `getEventRepository()`, `getShiftRepository()`, `getAttendanceRepository()` and `new Date()`, then calls `loadMyShifts`. No business rules in the page.
- `forbidden` (signed in but not a volunteer) → the same "volunteers only" panel as `/volunteer/shifts`, extracted to `src/app/volunteer/_components/volunteers-only.tsx` with a `title`/`message` and used from both pages, instead of copying it.
- Two sections, "Upcoming" and "Past", each a table: Event, Day, Time (`LocalTime`), Address (or "No address"), and for Past an "Hours" column with a Pending / Confirmed badge. Cancelled rows get a "Cancelled" badge. Each `<tr>` has `data-shift-id`. Empty states: "You have no upcoming shifts" with a link to `/volunteer/shifts`, and "No past shifts yet".
- `MY_SHIFTS_PATH` becomes `"/volunteer/my-shifts"`, so the top nav and the home card link here. `/volunteer/shifts` gets a "My shifts" link and My Shifts a "Find shifts" link back.

Page tests (`tests/integration/volunteer-my-shifts-page.test.tsx`), copying the setup of `volunteer-shifts-page.test.tsx` (mock `@/lib/auth/current-user`, mock `next/navigation`'s `redirect`, `vi.stubEnv("DATABASE_URL", "")`, fake `Date`), rendered with `renderToStaticMarkup(await Page())`:
- for `volunteer("vol-ana")`, lists exactly vol-ana's seed shifts, with event name, time and address
- upcoming section comes before past section (clock between the two seed days)
- does not contain any shift id vol-ana isn't on, nor other volunteers' ids
- past shifts show "Pending" / "Confirmed" from the attendance seed (clock after the seed shifts)
- a cancelled shift shows the "Cancelled" badge
- signed out redirects to sign-in with this page as the callback
- an organizer sees the volunteers-only panel and no rows
- the empty state for a volunteer with no assignments
- the nav's "My shifts" link points at `/volunteer/my-shifts` (in `home-page.test.tsx`)

## TDD order and commits

Each step is a red commit, then a green commit, then a refactor commit if needed. Run single files during the loop.

1. `test: add failing tests for myShiftRows (#22)` → `feat: add myShiftRows for the volunteer's own shifts (#22)`
2. `test: add failing tests for ShiftRepository.listByVolunteer (#22)` → `feat: list a volunteer's shifts in both shift repositories (#22)`
3. `test: add failing tests for the in-memory attendance repository (#22)` → `feat: add a read-only attendance repository with seed data (#22)`
4. `test: add failing tests for loadMyShifts (#22)` → `feat: load My Shifts with a server-side volunteer check (#22)`
5. `test: add failing tests for the My Shifts page (#22)` → `feat: add the /volunteer/my-shifts page (#22)`
6. `docs: update CLAUDE.md status for My Shifts (#22)`

Before the PR: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:coverage`.

## Decisions (approved)

1. **Hours status.** A read-only `AttendanceRepository` interface with an in-memory implementation and seed data, used in every mode. #18 adds the Prisma version behind the same interface.
2. **Cancelled shifts** are listed with a "Cancelled" badge.
3. **Past** means the shift has ended (`now >= end`). Past is ordered most recent first.
4. **Playwright is not added in this PR.** Follow-up PR: the "sign up → appears in My shifts → withdraw" E2E test, using the real demo sign-in (`AUTH_DEMO_LOGIN=true`, vol-ana) rather than any role switch. Until then the story is covered at the service level (step 4).
5. **Route:** `/volunteer/my-shifts`.
