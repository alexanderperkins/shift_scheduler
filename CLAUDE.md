# CLAUDE.md

Guidance for Claude Code when working in this repository.

@docs/PRD.md
@docs/hw4/context-management.md

## Project

Event Shift Scheduler: organizers create shifts with staffing limits, assign volunteers, and see coverage status and double-booking warnings. Volunteers see their own shifts. The PRD above is the source of truth for behavior. If a request conflicts with it, ask before going ahead.

Status: HW4 and HW5 done; P3 in progress. Done: staffing status (`src/lib/domain/staffing-status.ts`), conflict detection (domain: `src/lib/domain/conflicts.ts`), service hours calculation (domain: `src/lib/domain/service-hours.ts`, with the `AttendanceRecord` type in `attendance.ts`),
the volunteer signup check that blocks overlapping, full, cancelled, or duplicate signups (domain: `src/lib/domain/signup.ts`), shift and event repositories (in-memory with seed data, and Prisma) in `src/lib/repositories/`, the organizer editor at `/organizer` (issue #9): event and shift create/edit, cancel/restore, input validation in `src/lib/domain/shift-input.ts` and `event-input.ts`, and the role check in `src/lib/organizer/organizer-service.ts`, the organizer dashboard at `/organizer/dashboard` (issue #10): upcoming shifts with staffing status and double-booking flags, built by the pure `buildDashboard()` in `src/lib/domain/dashboard.ts` and loaded with a server-side role check by `src/lib/organizer/dashboard-service.ts`, and sign-in with Auth.js (issue #11, see the Auth bullet below), and the home page at `/` (issue #32): "Events I manage" and "My upcoming shifts" built by the pure `buildHomeSummary()` in `src/lib/domain/home-summary.ts` from the user's memberships, loaded by `src/lib/home/home-service.ts`, volunteer availability at `/availability` (issue #13): `isAvailable` and `planAddWindow` in `src/lib/domain/availability.ts`, input validation in `availability-input.ts`, the `Availability` model and repository, and the own-windows-only service (any signed-in user) in `src/lib/volunteer/availability-service.ts`, and volunteer sign-up and withdraw (issue #14): `checkWithdraw` in `src/lib/domain/withdraw.ts`, transactional `signUp`/`withdraw` on `ShiftRepository` (Prisma locks the User row, then the Shift row), the server role check in `src/lib/volunteer/signup-service.ts`, Server Actions in `src/app/volunteer/actions.ts`, and the `/volunteer/shifts` page. Paths shared with sibling issues (My Shifts #22, availability #13, create org #20) live in `src/lib/routes.ts`. `requireRole` (issue #12) is done: see the Auth bullet under Architecture decisions. Not started: the attendance table with check-in/out and confirming hours (#18).

Browse events (issue #21) is done: `/events` (nav link "Browse events") lists the PUBLISHED events of the orgs where the user is a VOLUNTEER, each with its upcoming (not started) non-cancelled shifts and open spots (`browseEvents()` in `src/lib/domain/browse-events.ts`). Filters live in the URL through a plain GET form (`?category=…&category=…&q=…`); `parseBrowseFilters()` (`src/lib/domain/browse-filters.ts`) drops unknown categories and trims and caps the name at 100 characters. Filtering happens in `EventRepository.listPublished` (in memory, and Prisma with `category: { in }` and `name: { contains, mode: "insensitive" }`). `src/lib/volunteer/browse-service.ts` loads it; non-volunteers get a notice. The page is read-only and links to `/volunteer/shifts`, which still lists every event of the org whatever its status (the #22 E2E test signs up for `pc-north` in Park Cleanup). Seed events now carry a status: all are PUBLISHED except Park Cleanup (DRAFT).

My Shifts (issue #22) is done, folded into `/volunteer/shifts` (there is no separate My Shifts page). A "My shifts" section at the top lists only the user's own shifts that haven't ended, soonest first (in progress and cancelled ones included, cancelled with a badge), with event name, time and address (`myUpcomingShifts` in `src/lib/volunteer/volunteer-shift-rows.ts`); its rows use `data-my-shift-id`. The collapsed "Ended shifts" table shows the address and an hours badge (Confirmed / Pending / Not checked in) from the pure `hoursStatus()` in `src/lib/domain/hours-status.ts`, which reads only that volunteer's records. Attendance is read through the read-only `AttendanceRepository` (`getAttendanceRepository()`): without a database it serves `seed-attendance.ts` (vol-ana: Confirmed on `shift-setup`, Pending on `shift-tickets`; vol-ben: Confirmed on `shift-tickets`, so tests can catch one volunteer's attendance leaking into another's badge); with a database it returns no records, so ended shifts show "Not checked in" until #18 adds the Prisma table behind the same interface. The page reads attendance only for the signed-in user's id.

AI schedule draft (issue #16) is done: see the "AI schedule draft" bullet under Architecture decisions. Review and publish (#17) is merged (PR #40), with its new `ShiftInvitation` and `Notification` tables; see the "Invitations" bullet under Architecture decisions.

Org admin (issue #20) is now done: `/orgs/new` creates an org with the creator as ORG_ADMIN; the home page lists "My organizations" (every membership, with its role) above the upcoming shifts, and each links to the org page `/orgs/[orgId]`. Any member sees the org's events (`summarizeOrgEvents`) and members (names and roles only) there, loaded by `loadOrgPage`; organizers and admins also get event links into the console and an "Open dashboard" button; only org admins see invite links and can change roles or remove members. There is no Organizer link in the site nav and no Members tab in the console. `/orgs/[orgId]/join/[token]` accepts an invite. Rules (slug, invite checks, last-admin rule) are pure functions in `src/lib/domain/org-admin.ts`; `src/lib/orgs/org-service.ts` checks the admin role on the server and runs them; data goes through `OrgRepository` (`getOrgRepository()`). Invites are single-use, expire after 7 days, and store only a SHA-256 hash of the token (`src/lib/orgs/invite-token.ts`). Without a database, memberships live in the in-memory org repository and the user repository reads them from there. Demo data: the one-click account Nora Newcomer (`user-newcomer`) belongs to no org, and `src/lib/repositories/seed-invites.ts` seeds fixed-token links to the demo org: `/orgs/org-demo/join/demo-join-as-volunteer` and `.../demo-join-as-organizer` (open), `.../demo-expired-invite` and `.../demo-used-invite`. These tokens are public on purpose, like demo sign-in.

## Context management

Follow the strategy in `docs/hw4/context-management.md` (imported above): one task per session, durable facts in files, `/clear` between Plan and Implement, and `/compact` with a focus hint mid-task.

## Tech stack

- **Next.js 16** (App Router, Turbopack) + **React 19**
- **TypeScript 5**, `strict` mode
- **Tailwind CSS 4**, configured in CSS (`src/app/globals.css`) through the `@tailwindcss/turbopack` loader in `next.config.ts`. There is no `tailwind.config.js` or PostCSS config.
- **Vitest 5** for unit and integration tests
- **ESLint 9** flat config (`eslint.config.mjs`). The `lint` script runs `eslint` directly, not `next lint`.
- **Prettier 3** (`.prettierrc.json`: width 100, double quotes, trailing commas, `endOfLine: auto` for Windows checkouts). `.prettierignore` skips `*.md`, migrations and generated code.
- **CI**: GitHub Actions (`.github/workflows/ci.yml`) and Vercel deploys. See "CI and deploys" below.
- **PostgreSQL** on Neon, through **Prisma 7** (`prisma-client` generator + `@prisma/adapter-pg`). Schema in `prisma/schema.prisma`, config in `prisma.config.ts`, generated client in `src/generated/prisma` (gitignored, rebuilt by `postinstall`). The app uses `DATABASE_URL` (pooled); the Prisma CLI uses `DIRECT_URL`. See `.env.example`.
- **Auth.js v5** (`next-auth@5` beta) with `@auth/prisma-adapter`. JWT sessions; the adapter's `Account`, `Session` and `VerificationToken` tables exist, but `Session` stays empty.
- **E2E runner**: not installed yet. Playwright is the intended choice. Ask before adding it.

## Commands

```bash
npm run dev                       # dev server at http://localhost:3000
npm run build                     # production build
npm run lint                      # ESLint
npm run format                    # Prettier: rewrite files
npm run format:check              # Prettier: check only (what CI runs)
npm run typecheck                 # next typegen && tsc --noEmit (what CI runs)
npm test                          # vitest run (single pass)
npm run test:coverage             # tests + coverage report; fails under 70% on any metric
npx vitest run tests/unit/x.test.ts   # one file
npx vitest run -t "name"          # tests matching a name
npx tsc --noEmit                  # type-check (needs the .next/ route types; npm run typecheck makes them)
npm run db:migrate -- --name x    # change schema.prisma, then create + apply a migration
npm run db:seed                   # upsert demo data (prisma/seed.ts)
npm run db:studio                 # browse the database
```

### Database workflow

- One shared `schema.prisma`. Only edit the models your issue owns. Core shared models (User, Org, Membership, Event, Shift, ShiftAssignment) change only with both partners agreeing.
- Every schema change ships with its own migration in the same PR. Never edit a migration that is already on `main`; add a new one.
- Before merging, pull `main` and run `npm run db:migrate` so your migration sits after your partner's.
- Each developer uses their own Neon branch (`dev-<name>`). Never commit `.env`.

`vitest.config.mts` resolves the `@/*` alias and runs tests in the Node environment (no jsdom). Test Server Components by rendering them to HTML with `renderToStaticMarkup` from `react-dom/server`; async pages can be awaited first (`renderToStaticMarkup(await Page())`). Anything that imports `next/font` (such as `layout.tsx`) can't be loaded in Vitest. Neither can `next-auth` (it imports `next/server` without an extension), so tests never load `src/lib/auth/auth.ts`: sign a user in or out with `vi.mock("@/lib/auth/session", () => ({ getSessionUserId }))`, and mock `@/lib/auth/auth` (`signIn`, `signOut`) in tests that render the sign-in page or the organizer layout. `session.ts` imports Auth.js lazily so that merely importing `getCurrentUser` stays loadable.

## Architecture decisions

- **Pure domain core.** Staffing status, conflict detection, and validation live in `src/lib/domain/` as pure, framework-free functions: no React, no Next, no I/O. This is the most heavily tested layer.
- **Repository boundary.** Data access goes through interfaces in `src/lib/repositories/`. Each has an in-memory implementation (unit tests, no-DB runs) and a Prisma one. `src/lib/repositories/index.ts` picks Prisma when `DATABASE_URL` is set, otherwise in-memory. Prisma repositories take only the slice of the client they need, so tests pass a fake.
- **Thin UI.** `src/app/` routes and components call into domain and repository code. Business rules never live in components.
- **Server-first.** Use Server Components by default. Add `"use client"` only for interactivity. Use Server Actions or route handlers for mutations.
- **Time model.** Store timestamps as ISO 8601 UTC. Shifts are half-open intervals `[start, end)`, so back-to-back shifts don't overlap. Convert to local time only for display.
- **Imports** use the `@/*` alias (maps to `./src/*`).
- **Volunteer mutations** go through `src/lib/volunteer/signup-service.ts`: it checks that the current user is a VOLUNTEER of the org stored on the shift's event (`canVolunteerIn`, which #12's `requireRole` may replace) and always acts on the current user, never an id from the client. Tests mock `@/lib/auth/current-user` (or `@/lib/auth/session`) and build users with `tests/helpers/users.ts`.
- **Availability** (issue #13): windows are half-open UTC intervals. `isAvailable(windows, volunteerId, range)` is true only when the volunteer's windows, joined where they overlap or touch, cover the whole range; the AI draft (#16) reuses it. Adding a window merges it with the volunteer's overlapping or touching windows (`planAddWindow`) in one repository transaction. `src/lib/volunteer/availability-service.ts` always acts for the signed-in `user.id` from `getCurrentUser()` (never an id from the browser) and lets any signed-in user manage their own windows, with or without an org membership (the top nav links everyone to `/availability`; the home page's dark prompt card still nudges only volunteers). The home page's "Add your availability" card reads the same repository. The `/availability` page is a week calendar (`src/app/availability/_components/availability-calendar.tsx`, client-only because it uses the browser's time zone): drag down a day to add a window, minute precision with a light snap to :00/:30 within 4 minutes, × on a block removes it. Its time math is pure in `src/lib/domain/availability-grid.ts` (minutes from local midnight, no Date) and local week/day bounds are in `src/lib/format/week.ts` (DST-aware day lengths). The datetime-local form stays below it for exact or multi-day windows and keyboard users. The calendar also draws the user's own non-cancelled signed-up shifts as striped, read-only "Occupied" blocks (`occupiedShifts` in `src/lib/domain/occupied-shifts.ts`, loaded by `listMyOccupiedShifts` in `src/lib/volunteer/occupied-service.ts`, drawn by `occupied-blocks.tsx`); sign-up and withdraw revalidate `/availability`. Windows belong to the person, not to an org (one set across all their orgs), but reads are scoped by org: there is no "list all"; `listOrgAvailability(deps, orgId)` is for that org's organizers and admins only and loads just the windows of the org's volunteers (`UserRepository.listVolunteerIds` + `AvailabilityRepository.listByVolunteers`). #16 must use it.
- **AI schedule draft** (issue #16). The event page's "Schedule draft" card (`src/app/organizer/_components/draft-panel.tsx`) has a "Draft schedule" button that posts `draftScheduleAction` (`src/app/organizer/actions.ts`); `src/lib/organizer/draft-service.ts` checks the role against the event's org, loads every shift (for overlaps), the org's volunteer ids and names and their availability through `listOrgAvailability`, runs a `DraftAgent` (`src/lib/ai/`), checks every proposal with the pure `validateDraft()` (`src/lib/domain/draft.ts`: the `checkSignup` rules at `now`, plus "not-volunteer" and "not-available"; accepted proposals count toward later ones), and saves a `DraftRun` (accepted and rejected proposals with reasons, model, tokens, `createdAt`) through `DraftRunRepository`. A paid draft (`DraftAgent.usesApi`) first claims the event's 60-second cooldown (`draftCooldownLeft` in `src/lib/domain/draft-cooldown.ts`; `DraftCooldownRepository`, a `DraftCooldown` row per event claimed by one conditional upsert) before Claude is called; the claim is kept when the draft fails, and of two simultaneous drafts only one runs. The rule-based drafter is never limited. The event page reads the draft through `loadLatestDraft`. A draft only adds people to open spots, never writes `ShiftAssignment` and is never shown to volunteers. `getDraftAgent()` uses Claude (`claude-draft-agent.ts`: `@anthropic-ai/sdk`, a manual tool loop over read-only tools on data already scoped to the org (open shifts come from the pure `openShifts()` in `src/lib/domain/open-shifts.ts`), other events' shifts shown only as busy times, a strict `submit_draft` tool, server-side refusal fallback) when `ANTHROPIC_API_KEY` is set (server env only), and otherwise the deterministic `planRuleBasedDraft()` (`src/lib/domain/rule-based-draft.ts`, model `"rule-based"`). Tests use a scripted fake `CreateMessage`; no test calls the API. The Draft Test Club demo data (`seed-draft-demo.ts`) is dated January 2027; load it through `draftDemoAt(now)`, which moves it forward by whole weeks once those dates pass.
- **Invitations** (issue #17). Publishing a draft and inviting by hand both create a `ShiftInvitation`; the volunteer is only on the shift (a `ShiftAssignment`) once they accept. Pending invitations hold a spot: `withPendingInvitations` counts them as assigned, and `planInvitations` (`src/lib/domain/invitation.ts`: `validateDraft` over those shifts, plus "already-invited") is the one check for publish, draft edits, manual invites and new drafts. `checkAccept` re-runs `checkSignup` on real assignments; only the invited volunteer can answer (anyone else gets "not found"), and accepting also needs them to still volunteer for the event's org. Removing someone uses the withdraw rules and leaves a `Notification` (kind `SHIFT_REMOVED`). Data goes through `InvitationRepository` (`getInvitationRepository()`; Prisma locks the volunteers' User rows, then the Shift rows, like sign-up; in memory it writes through the shift and event repositories). Organizer services are in `src/lib/organizer/publish-service.ts` (`editDraft`, `publishDraft`, `inviteVolunteer`, `removeVolunteer`, `listEventInvitations`), the volunteer's in `src/lib/volunteer/inbox-service.ts`; messages in `publish-messages.ts`. UI: the draft card's Remove/Replace and "Publish and send invitations", the event page's Volunteers card (`volunteers-panel.tsx`), the bell in `SiteNav` (`notification-bell.tsx`, a client component that fetches `/api/notifications/count`), and `/notifications` (Accept/Decline; opening it marks notices read). Small Server Action forms use `ActionForm` (`src/app/_components/action-form.tsx`). The new tables use plain ids (no relations), so `User` and `Shift` are unchanged; the migration adds a partial unique index for one pending invitation per shift and volunteer. Publishing sets `Event.status` to `PUBLISHED` (`OrgEvent.status`, `EventRepository.publish`) and claims `DraftRun.publishedAt` (a conditional update) in the same transaction as the invitations, so a second or simultaneous publish of the same run sends nothing.
- **Auth.** Auth.js is set up in `src/lib/auth/auth.ts` (route handler `src/app/api/auth/[...nextauth]/route.ts`, sign-in page `/signin`). Providers: one-click demo sign-in (Credentials provider `demo`, only for the seeded `user-admin`, `user-organizer` and `vol-ana`, behind `AUTH_DEMO_LOGIN=true`), and GitHub OAuth when `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` and `DATABASE_URL` are set. The JWT holds only the user id and name; no roles. `getCurrentUser()` (`src/lib/auth/current-user.ts`) reads the id through `getSessionUserId()` (`src/lib/auth/session.ts`) and loads memberships fresh through `UserRepository` (`src/lib/repositories/`), returning `{ id, name, memberships, orgId, role }` (`orgId`/`role` come from the primary membership, `toCurrentUser` in `permissions.ts`). `src/proxy.ts` (Next 16's middleware) sends signed-out visitors of `/organizer/**` to `/signin` with a same-origin `callbackUrl` (`src/lib/auth/protected-paths.ts`); it checks sign-in only. The home page redirects signed-out visitors itself, and sign-in lands on `/` when there is no callback. Roles are checked on the server: mutations go through `src/lib/organizer/organizer-service.ts`, which checks the role against the org stored on the event before validating, so Server Actions stay thin wrappers. `requireRole(orgId, roles)` (issue #12, `src/lib/auth/require-role.ts`) wraps `getCurrentUser()`: it returns the user when their membership in `orgId` has one of `roles`, and throws `ForbiddenError` (`status: 403`, generic message) when they are signed out, not a member of that org, or have another role there. Only the membership for `orgId` counts, never the primary role. An optional third argument loads the user instead of `getCurrentUser()`, so services with an injected `deps.user` check that user. `organizer-service.ts`'s `authorizeEvent` uses it with `EVENT_MANAGER_ROLES` (`permissions.ts`) and maps `ForbiddenError` to `{ status: "forbidden" }`, so Server Actions return a result instead of throwing to the client. `createEvent` still uses `canManageEvents`, and volunteer services still use `canVolunteerIn`; new server-side role checks should use `requireRole`.
- **Auth env vars.** `AUTH_SECRET` (required wherever auth runs, different per environment), `AUTH_DEMO_LOGIN`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`. The GitHub OAuth callback is `<origin>/api/auth/callback/github`. Vercel needs no `AUTH_URL`/`AUTH_TRUST_HOST`.
- **One org at a time.** A user can organize several orgs, so organizer pages never assume "the user's org". The dashboard, the events index and the new event page take `?org=<id>` (`organizerDashboardPath`, `organizerEventsPath`, `newEventPath` in `src/lib/routes.ts`); `pickManagedOrgId(user, requested)` (`permissions.ts`) returns that org only if the user manages it, falls back to their first managed org only when the URL names none, and refuses (null) otherwise. An event page uses its event's org. The console layout is only the shell (site nav); each page wraps itself in `ConsoleFrame` (`src/app/organizer/_components/console-frame.tsx`: "← Dashboard" for that org and that org's events from `loadConsoleEvents`). The org page's "Open dashboard" and the dashboard's "Manage events" carry the org; the dashboard names the org (to reach another org, go through its org page). Every page in the chain has a `BackLink` (`src/app/_components/back-link.tsx`) one level up: org pages (and `/orgs/new`, the join page) → "← Home", the dashboard → "← <org name>" (its org page), console pages → "← Dashboard". `saveEventAction` creates an event in the org the form was opened for.
- **Organizer UI** (`src/app/organizer/(console)/`, a route group whose layout is the events console) uses the home page's light style, like the dashboard (`src/app/organizer/dashboard/`, outside the group, with a "Manage events" link into the console): `SiteNav` on top, a "← Dashboard" link, the org's events in a white card on the left, and on an event page the event name with an "Edit details" button (`event-header.tsx`; the event details form stays hidden until it is opened), the event's optional description and link under the name, and the shift table with stats. The shift form is hidden too: the "+ Add shift" link (`?add=1`) or a row's Edit (`?shift=<id>`) opens it below the table, and saving or its Close link goes back to the plain event URL; saving the event details closes that form too. Events have an optional `description` (up to 2000 characters) and an optional `link` (an absolute http or https URL, up to 500 characters; anything else, such as `javascript:`, is rejected by `validateEventInput`), opened in a new tab with `rel="noopener noreferrer"`. The console's components are styled with the `ops-*` and `alarm` tokens in `globals.css`; the layout's `home-theme` class points those tokens at the home palette (and `ops-primary` makes primary buttons teal), so the same components keep the ops look elsewhere, such as `/availability`. Shift times are entered and shown in the browser's time zone (`src/lib/format/datetime-local.ts`, `LocalTime`) and stored as UTC.

## Coding conventions

- Use named exports. Use default exports only where Next.js requires them (`page.tsx`, `layout.tsx`, etc.).
- Never use `any`. Prefer `unknown` and narrow it. Model statuses as string-literal unions (`"understaffed" | "covered" | "overstaffed"`).
- Domain functions return new values and never mutate their inputs.
- Field names follow the PRD exactly: `id`, `eventId`, `start`, `end`, `minStaff`, `maxStaff`, `cancelled`, `assignedVolunteerIds`.
- Files are kebab-case (`staffing-status.ts`), components are PascalCase, and functions and variables are camelCase.
- Validate input at boundaries (forms, actions, route handlers). Domain functions may assume valid input.
- Keep `lint`, `format:check` and `typecheck` clean before every commit. Use Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).

## Testing strategy: strict test-first TDD

**Red → Green → Refactor, every time.** Write a failing test first, run it, and confirm it fails for the expected reason. Then write the minimum code that makes it pass, then refactor with the tests green. Don't write production code without a failing test that requires it.

| Layer | Location | Scope |
|---|---|---|
| Unit | `tests/unit/` | Pure domain functions: staffing status, conflicts, validation |
| Integration | `tests/integration/` | Repositories, Server Actions, and route handlers working together |
| E2E | `tests/e2e/` | Full user stories in a browser (Playwright, once added) |

- Every PRD rule gets explicit tests, including edge cases: exactly `minStaff`, exactly `maxStaff`, zero assigned, back-to-back shifts (no conflict), one-minute overlaps, a shift fully inside another, and cancelled shifts (ignored).
- Each PRD user story gets at least one E2E test.
- Name tests by behavior (`"reports understaffed when assigned < minStaff"`), not by implementation.
- Don't weaken, skip, or delete a failing test to make the suite pass. Fix the code, or ask if the test itself looks wrong.
- Keep tests deterministic: inject the clock and IDs, and don't depend on real time or network.

## Do's and don'ts

**Do**
- Re-read the PRD rules before implementing or changing domain logic.
- Keep each change small and focused on a single behavior.
- Update this file when the architecture changes.

**Don't**
- Add dependencies without asking.
- Put business rules in React components or route files.
- Use `Date` arithmetic in local time for overlap checks.
- Commit `.env*` files or secrets.

## Hooks and guardrails

**Git pre-commit (secretlint).** `npm install` installs secretlint (devDependency) and runs the `prepare` script, which points `core.hooksPath` at `.githooks/` (it silently skips where there is no git repo, e.g. Vercel builds). `.githooks/pre-commit` runs `scripts/secretlint-staged.mjs`, which copies the staged content (what git will actually commit, not the working tree) into a temp folder and scans it with the recommended rule preset (`.secretlintrc.json`, ignores in `.secretlintignore`) and blocks the commit if a secret is found. No separate install is needed. `npm run secretlint` scans the whole repo. CI also runs Gitleaks over the full history in `.github/workflows/gitleaks.yml` as a second layer. Never bypass the hook with `--no-verify`; if it flags a false positive, add a `// secretlint-disable-line` comment and explain why in the PR.

**Claude Code hooks** live in `.claude/settings.json` and call Node scripts in `.claude/hooks/`:

| Event | Script | What it does |
|---|---|---|
| `PreToolUse` (Edit, MultiEdit, Write, NotebookEdit) | `guard-protected-files.mjs` | Blocks edits to `.env` and `.env.*` (except `.env.example`) and to any file in a migration folder that is already on `main` (`origin/main`, then local `main`; if neither exists it protects the migrations on `HEAD` and warns). Paths are compared case-insensitively. Exit code 2 shows Claude the reason. |
| `PostToolUse` (Edit, MultiEdit, Write) | `lint-edited-file.mjs` | Runs `eslint --fix` on the edited JS/TS file. Errors ESLint can't fix go back to Claude to fix. (Prettier is installed, but the hook doesn't format yet: run `npm run format` before committing.) |
| `Stop` | `run-tests-on-stop.mjs` | Runs `npm test` when Claude finishes. On failure it shows Claude the last 60 lines and keeps it working; if it is already continuing because of this hook (`stop_hook_active`), it lets Claude stop so it can't loop. |

Each script exports its logic and keeps only a thin stdin/stdout entry point. Tests: `tests/unit/guard-protected-files.test.ts`, `tests/integration/claude-hooks.test.ts` (lint and Stop hooks) and `tests/integration/secretlint-staged.test.ts` (pre-commit scan, including the staged-then-edited case). `npm run test:coverage` covers `src/`, `.claude/hooks/` and `scripts/`. The guard only covers Claude's file-edit tools, not shell commands, so the `.env` read denies in `permissions` still matter. To try a hook by hand, pipe a payload into it, for example `echo '{"tool_input":{"file_path":".env"}}' | node .claude/hooks/guard-protected-files.mjs`.

## CI and deploys

- **`.github/workflows/ci.yml`** runs on every pull request and on pushes to `main`. It has four parallel jobs, whose ids are the required check names:
  - `lint`: ESLint + `format:check`
  - `typecheck`
  - `test`: `test:coverage`, with 70% thresholds in `vitest.config.mts`. The coverage report is uploaded as an artifact.
  - `audit`: `npm audit --audit-level=high`

  It uses no database and no secrets: without `DATABASE_URL` the app runs on the in-memory repositories. Node comes from `.nvmrc` (24).
- **Branch protection on `main`** requires a reviewed PR and the `lint`, `typecheck`, `test`, `audit` and gitleaks `scan` checks.
- **Vercel** builds with `npm run build:vercel` (`scripts/vercel-build.mjs`). Production deploys (`main`) run `prisma migrate deploy` against the Neon `production` branch, then `next build`. Preview deploys (one per PR) only build, and run on in-memory data. `DATABASE_URL` and `DIRECT_URL` are set only for Production, and only in Vercel. Never commit them or add them to GitHub secrets.
- Playwright E2E is not in CI yet. It comes in a later PR.

## Pull request reviews

Every PR is reviewed against `docs/p3/review-checklist.md`: the issue's acceptance criteria, the code, the tests, and the Project 3 requirements. Write `@claude review` in a PR comment to have the Claude Code GitHub Action (`.github/workflows/claude.yml`) post that review. The action only runs on PRs, only when someone writes `@claude`, and only reviews: it checks the code and the P3 requirements, can't edit files or push, and doesn't replace the partner's review. When you write a PR, fill in `.github/pull_request_template.md`: link the issue with `Closes #<n>`, list the "P3 requirements covered", and include the AI disclosure, because the review checks for all three.

## Security notes (OWASP awareness)

- **Broken access control (A01):** Enforce roles on the server for every mutation. Organizers manage their own org's events, volunteers see only their own shifts, and org admins manage organizers. Hiding buttons in the UI is not access control, and neither is `src/proxy.ts`, which only checks sign-in. Check roles with `requireRole(orgId, roles)` in `src/lib/auth/require-role.ts`. Pass the org stored on the record being changed (the event's or shift's org), never an org id from the browser. Catch its `ForbiddenError` (403) in the service and return a "forbidden" result, as `organizer-service.ts` does, rather than letting it reach the client. Tests: `tests/unit/require-role.test.ts`, plus the volunteer and signed-out create-shift tests in `tests/integration/organizer-actions.test.ts`.
- **Demo sign-in:** with `AUTH_DEMO_LOGIN=true`, anyone with the URL can sign in as the demo org admin, organizer or volunteer. That is intended for the graded demo with fake seed data. Turn it off for any deployment with real data.
- **Injection (A03):** When PostgreSQL lands, use only parameterized queries or ORM query builders. Never build SQL with string concatenation.
- **XSS:** Rely on React's escaping. Don't use `dangerouslySetInnerHTML` with user content.
- **Input validation:** Check types, ranges (`0 ≤ minStaff ≤ maxStaff`, `end > start`), and ID ownership on the server.
- **Secrets & config (A05):** Load secrets from environment variables, never commit them, and never expose them through `NEXT_PUBLIC_*`.
- **Invite links:** tokens are 32 random bytes; only their SHA-256 hash is stored, a link works once (claimed with a conditional update in a transaction) and for 7 days, and a link for another org reveals nothing about the invite. Redeeming rolls the claim back when the user is already a member (`createMany` with `skipDuplicates`), so a parallel join doesn't burn the link or crash.
- **Last-admin rule:** `OrgRepository.changeMember` checks it and writes in one transaction that locks the `Org` row (`SELECT … FOR UPDATE`, parameterized `$queryRaw`), so two admins demoting each other at once can't leave an org with no admin.
- **Data exposure:** Return only the fields a role needs. Don't leak other volunteers' details to a volunteer.
- **Dependencies (A06):** Run `npm audit` periodically and keep Next.js patched.
