# Plan: Volunteer availability (issue #13)

## Context

Issue #13: *As a volunteer, I want to set when I'm available so organizers and the AI drafter can schedule me.*

Acceptance criteria:
- New `Availability` model (userId, start, end) + migration
- Volunteer can add/remove availability windows; overlapping windows are rejected or merged
- Pure `isAvailable(windows, shift)` with unit tests (fully inside, partial overlap, back-to-back)
- A volunteer can only read/edit their own availability

Related code today:
- `src/lib/domain/conflicts.ts` has `shiftsOverlap` (half-open `[start, end)`) and `byStartThenId`.
- `src/lib/domain/shift-input.ts` validates ISO 8601 times with an explicit offset (`parseInstant`, private).
- `src/lib/auth/current-user.ts` is the auth stub (`getCurrentUser()`), to be replaced by #11.
- `src/lib/organizer/organizer-service.ts` is the pattern for "role check, then validate, then write" with injected deps.
- The parked #16 patch (`validateDraft` red tests) already calls `isAvailable(windows, volunteerId, range)` with `AvailabilityWindow = { volunteerId, start, end }`. This plan keeps that exact signature so #16 can reuse it unchanged.

Out of scope: organizers viewing or editing someone else's availability (comes with #16 / the organizer views), recurring weekly availability, time-zone preferences, E2E tests (Playwright not installed).

## Layers

```
src/app/availability/            page.tsx (Server Component), actions.ts (thin Server Actions),
                                 _components/availability-form.tsx ("use client", datetime-local -> UTC)
src/lib/volunteer/
  availability-service.ts        role check + validation + merge, deps injected (user, repository)
src/lib/domain/
  availability.ts                pure: AvailabilityWindow, isAvailable, planAddWindow
  availability-input.ts          pure: validateAvailabilityInput (boundary validation)
  field-parsing.ts               + parseInstant (moved from shift-input.ts, refactor)
src/lib/repositories/
  availability-repository.ts     interface
  in-memory-availability-repository.ts, prisma-availability-repository.ts, seed-availability.ts
  index.ts                       + getAvailabilityRepository()
prisma/schema.prisma             + model Availability, + User.availability back-relation
prisma/migrations/<ts>_availability/migration.sql
```

## Domain: `src/lib/domain/availability.ts`

```ts
/** A time a volunteer can work. ISO 8601 UTC; half-open [start, end). */
export type AvailabilityWindow = {
  readonly volunteerId: string;
  readonly start: string;
  readonly end: string;
};

/** A stored window: what the repository returns. */
export type Availability = AvailabilityWindow & { readonly id: string };

/** True when volunteerId's windows cover all of range. Touching or overlapping windows count as one. */
export function isAvailable(
  windows: readonly AvailabilityWindow[],
  volunteerId: string,
  range: { readonly start: string; readonly end: string },
): boolean;

/** What adding `added` to a volunteer's stored windows does: the stored windows it absorbs, and the merged window to save. */
export function planAddWindow(
  existing: readonly Availability[],
  added: AvailabilityWindow,
): { readonly window: AvailabilityWindow; readonly absorbedIds: readonly string[] };
```

Rules:
1. **Coverage is exact:** a shift `[s, e)` is available only if, after merging, one window has `start <= s` and `end >= e`. A window that only partly overlaps does not count. A back-to-back window (ends when the shift starts) does not count.
2. **Touching windows merge** (`09:00-11:00` + `11:00-13:00` = `09:00-13:00`), because together they cover every minute in between. A gap of even one minute does not merge.
3. **Overlapping windows are merged, not rejected.** Adding a window that overlaps or touches stored windows replaces them with one window spanning all of them. Rejecting would force the volunteer to delete and re-add, and merging never loses time. The page tells the volunteer when a merge happened. (Merging is done by a private helper inside `isAvailable` and by `planAddWindow`; no separate `mergeWindows` export was needed.)
4. **Only the given volunteer's windows** are used; other volunteers' windows are ignored, so #16 can pass everyone's windows at once.
5. Times compare as epoch ms (`Date.parse`), never local-time arithmetic. Merged windows are returned as `toISOString()` UTC.
6. Never mutates inputs.

## Boundary validation: `src/lib/domain/availability-input.ts`

`validateAvailabilityInput(raw: { start?: unknown; end?: unknown })` returns `{ ok: true, value: { start, end } } | { ok: false, errors }`, same shape as `validateShiftInput`:
- both required, ISO 8601 with an explicit offset (reuse `parseInstant`, moved to `field-parsing.ts`)
- end must be after start (equal is rejected)
- a window can be at most 14 days long (`MAX_WINDOW_DAYS`), to keep input sane

## Permissions and service: `src/lib/volunteer/availability-service.ts`

- **Who (changed 2026-12-14):** any signed-in user can manage their own availability, whether or not they belong to an org, because availability is the person's, not an org's. Signed-out visitors are refused. (The first version required a `VOLUNTEER` membership through `canVolunteer`; that gate and the function were removed.)
- Every call takes `deps = { user, availability }`. The volunteer id is **always `user.id`**; no function accepts a volunteer id from the browser, so a volunteer can only read or edit their own windows (A01).
- `listMyAvailability(deps)` returns `Availability[]` or `forbidden`.
- `addAvailability(deps, raw)`: role check first, then validation, then `planAddWindow` against the user's stored windows, then one repository write. Result: `saved` (with `id` and `mergedCount`) / `invalid` / `forbidden`.
- `removeAvailability(deps, id)`: role check; the repository deletes only where `id` **and** `volunteerId` match, so another user's id returns `not-found` (we don't reveal that it exists).
- Only `{ id, start, end }` goes to the page; no other user's data is ever loaded.

**#11 handoff:** the service only reads `user.id`, so only `getCurrentUser` needs to change if the user shape does.

## Repository

```ts
export interface AvailabilityRepository {
  /** One volunteer's windows, ordered by start then id. */
  listByVolunteer(volunteerId: string): Promise<Availability[]>;
  /** Only the given volunteers' windows, ordered by volunteer, start, id. Callers pass one org's volunteers. */
  listByVolunteers(volunteerIds: readonly string[]): Promise<Availability[]>;
  /** Saves `window` and deletes `absorbedIds` (only the volunteer's own) in one transaction. */
  add(window: AvailabilityWindow, absorbedIds: readonly string[]): Promise<Availability>;
  /** Deletes the window only if it belongs to volunteerId. True when a row was deleted. */
  remove(volunteerId: string, id: string): Promise<boolean>;
}
```

- **Org scoping (decided 2026-12-14):** a volunteer keeps one set of windows across all their orgs (their free time is the same whichever org asks), but reads are scoped by org. There is deliberately no `listAll()`. `listOrgAvailability(deps, orgId)` in the service checks `canManageEvents(user, orgId)`, gets the org's volunteer ids from `UserRepository.listVolunteerIds(orgId)`, and loads only their windows, so an organizer or the AI draft (#16) never sees anyone outside the org.
- In-memory: seeded with a few windows for the demo volunteers (`seed-availability.ts`), injectable `newId`.
- Prisma: takes only the slice it needs (`availability.findMany/create/deleteMany` + `$transaction`), so tests pass a fake, like the shift and event repositories. `add` runs `deleteMany({ where: { id: { in }, userId } })` and `create` in `$transaction`.
- `getAvailabilityRepository()` in `index.ts`, chosen by `DATABASE_URL` like the others.

## Schema and migration

```prisma
/// A time a volunteer can work. Half-open [start, end) in UTC. Mirrors src/lib/domain/availability.ts.
model Availability {
  id        String   @id @default(cuid())
  userId    String
  start     DateTime @db.Timestamptz(3)
  end       DateTime @db.Timestamptz(3)
  createdAt DateTime @default(now()) @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, start])
}
```

`User` gets one back-relation line, `availability Availability[]`, which Prisma requires. It adds **no column** to the `User` table (the migration only creates `Availability`), but `User` is a shared core model, so it is called out in the PR for the partner to agree to. The migration is generated with `prisma migrate diff` from the `main` schema and checked against a local PostgreSQL. `prisma/seed.ts` upserts the same demo windows.

## UI: `/availability`

- Server Component page: loads the current user's windows through the service. Signed out or not a volunteer shows a "no access" message.
- List of windows (local time via the existing `LocalTime` component), each with a **Remove** button that posts a form (works before JavaScript loads).
- An "Add availability" client form with two `datetime-local` inputs converted to UTC with `localInputToIso` and validated in the browser with the same `validateAvailabilityInput`, then on the server again.
- After saving: "Saved." or "Saved and merged with N overlapping window(s)."
- A link from the home page. Tests render the page with `renderToStaticMarkup`, like the organizer pages.

## TDD steps (each red and green committed separately)

1. `isAvailable`: fully inside, exact match, partial overlap (both sides), back-to-back before and after, touching windows joined in any order, overlapping windows joined, one-minute gap, other volunteer's windows ignored, no windows. (Brings over the parked #16 availability tests.)
2. `planAddWindow`: no overlap, overlap, touching, swallowing several, a window fully inside an existing one, other volunteers untouched, inputs not mutated.
3. Refactor: move `parseInstant` to `field-parsing.ts` (shift-input tests stay green).
4. `validateAvailabilityInput`: missing, malformed, no offset, end = start, end < start, over 14 days, converts offsets to UTC.
5. (removed) `canVolunteer`: any signed-in user may now set their own availability.
6. In-memory repository, then Prisma repository against a fake client (ownership in `remove`, transaction in `add`).
7. Service: forbidden for signed out and non-volunteers (checked before validation), invalid input writes nothing, merge, remove only own (another user's id = not-found).
8. Server Actions and page render.

## Verification

`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:coverage` (70% thresholds), plus applying the migration to a throwaway local PostgreSQL. Update `CLAUDE.md` (status, architecture) and add an "Availability rules" section to `docs/PRD.md`.
