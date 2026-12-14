# Plan: Sign-in with Auth.js (issue #11)

## Context

Issue #11 (Sprint 1, label `auth`): *As a user, I want to sign in so the app knows who I am and what I can do.*

Acceptance criteria (verbatim):
- [ ] Auth.js with the Prisma adapter; Account/Session/VerificationToken tables added in a new migration
- [ ] At least one provider works locally and on Vercel (GitHub OAuth or email magic link)
- [ ] Signed-out users visiting a protected page are redirected to sign-in
- [ ] Exports `getCurrentUser()` returning `{ id, orgId, role }` (the shape partner A stubs against)
- [ ] Secrets only in env vars (`AUTH_SECRET`, provider keys)

Definition of Done: failing tests committed before the implementation, coverage of touched code ≥ 70%, lint/tsc/CI clean, server-side role checks, no secrets committed, only needed fields sent to the client, PR with C.L.E.A.R. review and AI disclosure.

What exists today:
- `src/lib/auth/current-user.ts`: `getCurrentUser(): Promise<CurrentUser | null>`, a stub that returns one of three hard-coded demo users picked by `DEMO_USER_ROLE`.
- `CurrentUser` in `src/lib/domain/permissions.ts` is `{ id, name, memberships: { orgId, role }[] }`. `canManageEvents` and `managedOrgId` read `memberships`.
- Callers: `src/app/organizer/layout.tsx`, `organizer/events/page.tsx`, `organizer/events/[eventId]/page.tsx`, `organizer/actions.ts` (passes the user to `organizer-service.ts`, which runs `canManageEvents`).
- Tests that use `DEMO_USER_ROLE`: `tests/unit/current-user.test.ts`, `tests/integration/organizer-actions.test.ts`, `tests/integration/organizer-event-page.test.tsx`.
- `prisma/schema.prisma`: `User` already uses the Auth.js adapter field names (`email`, `emailVerified`, `image`). There are no Auth.js tables yet. One migration so far: `20261210200000_init`.
- `prisma/seed.ts` seeds `user-admin` (ORG_ADMIN), `user-organizer` (ORGANIZER) and `vol-ana` … `vol-eli` (VOLUNTEER) in `org-demo`.

## Where the issue differs from the brief (please confirm)

The brief said to use JWT sessions with no new tables and to keep `getCurrentUser()`'s return type, unless the issue requires otherwise. The issue does require otherwise in three places. This plan follows the issue, and keeps your brief wherever the issue allows:

1. **Tables.** The issue requires the Prisma adapter and a migration that adds Account, Session and VerificationToken. **Plan:** add them, but still use `session: { strategy: "jwt" }`. Auth.js's Credentials provider (the one-click demo sign-in) only works with JWT sessions. With JWT the adapter still stores GitHub users and accounts, but the `Session` table stays empty. That meets the criterion as written. The PR notes that the table exists only for the adapter.
2. **Provider.** The issue requires GitHub OAuth or an email magic link. Demo sign-in alone doesn't count. **Plan:** add GitHub OAuth (no email service or new dependency needed) *and* the demo Credentials provider. Graders use the demo buttons. GitHub shows the real provider works locally and on Vercel.
3. **Return shape.** The issue says `{ id, orgId, role }`, while the code uses `{ id, name, memberships }`. **Plan:** make an additive change. `CurrentUser` keeps `id`, `name` and `memberships`, so nothing that uses it breaks, and gains `orgId: string | null` and `role: Role | null`, taken from the user's primary membership. The signature `getCurrentUser(): Promise<CurrentUser | null>` stays the same. Partner A's `{ id, orgId, role }` stubs then type-check against it.

Also needs agreement:
- **`User` is a core shared model.** The adapter needs `accounts Account[]` and `sessions Session[]` relation fields on `User`. These are Prisma-only relation fields with no column change on `"User"`, but CLAUDE.md requires both partners to agree to any change to the `User` model. Ask partner A before the migration commit.
- **`DEMO_USER_ROLE` is removed.** Real sign-in replaces it. The three tests that stub it are rewritten to mock the signed-in session instead (see TDD step 6). Their assertions stay the same, so nothing is weakened.

## Design

### Dependencies (need your approval before install)

| Package | Kind | Why |
|---|---|---|
| `next-auth@5` (Auth.js v5; install whatever npm tags as current v5, check `npm view next-auth dist-tags` first) | dependency | App Router `auth()`, `signIn`, `signOut`, route handlers |
| `@auth/prisma-adapter` | dependency | The Prisma adapter the issue requires |

No other packages. GitHub and Credentials providers ship with `next-auth`.

**Risk to check in the first implementation step:** we use Prisma 7's `prisma-client` generator with a custom output (`src/generated/prisma`). `@auth/prisma-adapter`'s type parameter expects `@prisma/client`'s `PrismaClient`. If the types don't line up, wrap the adapter in a small typed function in `src/lib/auth/adapter.ts` rather than using `any`. If that turns out to be awkward, stop and report back.

### Environment variables

| Var | Local `.env` | Vercel (Production) | Vercel (Preview) | Notes |
|---|---|---|---|---|
| `AUTH_SECRET` | yes | **yes** | **yes** | Generate with `npx auth secret` or `openssl rand -base64 32`. Use a different value per environment. |
| `AUTH_GITHUB_ID` | yes (local OAuth app) | **yes** (prod OAuth app) | optional | Create one GitHub OAuth App per environment. |
| `AUTH_GITHUB_SECRET` | yes | **yes** | optional | Same. |
| `AUTH_DEMO_LOGIN` | `true` | **`true`** (graders need it) | `true` | Turns on the one-click demo provider. Anything else turns it off. |
| `DATABASE_URL` / `DIRECT_URL` | already set | already set | already set | Unchanged. |

GitHub OAuth App callback URLs:
- Local: `http://localhost:3000/api/auth/callback/github`
- Production: `https://<your-app>.vercel.app/api/auth/callback/github`

Preview deployments get random URLs that won't match a GitHub callback, so GitHub sign-in won't work there. Demo sign-in still will. `AUTH_URL` and `AUTH_TRUST_HOST` aren't needed on Vercel, because Auth.js v5 detects Vercel's host on its own. Add them locally only if `npm start` complains about an untrusted host.

`.env.example` gets the four `AUTH_*` names with empty or placeholder values. (The current permission settings block me from reading `.env.example`, so I'll append to it with an edit, or you can paste the lines in.)

### Files

| File | Purpose |
|---|---|
| `src/lib/auth/demo-accounts.ts` | `DEMO_ACCOUNTS`: the three one-click users (`user-admin`, `user-organizer`, `vol-ana`) with labels. `parseDemoUserId(input: unknown): string \| null` is the boundary check: it accepts only those three ids. `isDemoLoginEnabled(env)` checks `AUTH_DEMO_LOGIN`. |
| `src/lib/auth/authorize-demo.ts` | `authorizeDemo(credentials: unknown, deps)`: parses the id, checks the flag, looks the user up through `UserRepository`, and returns `{ id, name, email }` or `null`. It is pure apart from the injected repository. |
| `src/lib/auth/auth.ts` | `NextAuth({...})`: providers (GitHub when `AUTH_GITHUB_ID` is set; Credentials `"demo"` when the demo flag is on), `adapter: PrismaAdapter(prisma)` only when `DATABASE_URL` is set, `session.strategy = "jwt"`, `pages.signIn = "/signin"`. Exports `handlers`, `auth`, `signIn`, `signOut`. |
| `src/lib/auth/callbacks.ts` | Exported `jwt` and `session` callbacks. The token and the session carry only the user id (`sub`), not roles. Roles are read fresh from Membership on every request, so a change made by an org admin (#5) applies at once and #12 can trust it. |
| `src/lib/auth/session.ts` | `getSessionUserId(): Promise<string \| null>`: the only module that calls `auth()`. It is the seam tests mock, so Vitest never loads `next-auth`. |
| `src/lib/auth/current-user.ts` | `getCurrentUser()` keeps its signature. Inside: `getSessionUserId()` → `getUserRepository().findCurrentUser(id)` → `CurrentUser \| null`. It returns null when signed out or when the user has no row. |
| `src/lib/domain/permissions.ts` | `CurrentUser` gains `orgId` and `role`. New pure `toCurrentUser({ id, name, memberships })` derives them: the first membership by a fixed role order (ORG_ADMIN > ORGANIZER > VOLUNTEER), ties broken by `orgId`, and null for both when there are no memberships. |
| `src/lib/repositories/user-repository.ts` | `UserRepository { findCurrentUser(id): Promise<CurrentUser \| null> }`. |
| `src/lib/repositories/in-memory-user-repository.ts`, `prisma-user-repository.ts` | Same pattern as the shift and event repos. Prisma selects only `id`, `name` and `memberships { orgId, role }`, so email and image never leave the server. Add `getUserRepository()` to `repositories/index.ts`. |
| `src/lib/repositories/seed-users.ts` | The demo users and memberships. `prisma/seed.ts` imports it (like `seedShifts`), so in-memory and DB data stay in step. |
| `src/lib/auth/protected-paths.ts` | Pure `signInRedirect(pathname, search, isSignedIn): string \| null`. It returns `/signin?callbackUrl=…` for a signed-out visit to `/organizer` or `/organizer/**`, otherwise null. `callbackUrl` is always a same-origin relative path. |
| `src/proxy.ts` | Next 16's replacement for `middleware.ts`. It wraps `auth`, calls `signInRedirect`, and uses the matcher `/organizer/:path*`. It only checks sign-in, not roles. |
| `src/app/api/auth/[...nextauth]/route.ts` | `export const { GET, POST } = handlers`. |
| `src/app/signin/page.tsx` | Server Component with three "Sign in as Avery (Org admin) / Olivia (Organizer) / Ana (Volunteer)" buttons, each a form posting a Server Action that calls `signIn("demo", { userId, redirectTo })`. There is also a "Sign in with GitHub" button when GitHub is set up. Shown buttons depend on the env flags. Signing in as another demo user replaces the session, so switching roles takes one click. |
| `src/app/organizer/layout.tsx` | Adds a Sign out button and a "Switch role" link to `/signin` in the header. It keeps the server-side `NoAccess` check, so the proxy isn't the only gate. |
| `prisma/schema.prisma` + `prisma/migrations/<ts>_auth_tables/` | `Account`, `Session` and `VerificationToken` exactly as in the Auth.js Prisma adapter docs (timestamps as `Timestamptz(3)` to match the repo), plus the two relation fields on `User`. |

### Decisions

1. **Demo sign-in is opt-in through an env flag** and allows only the three seeded ids. Anyone with the URL can sign in as the demo admin. That's acceptable for a graded demo with fake data, but the PR and CLAUDE.md will say to turn the flag off for a real deployment.
2. **No roles in the JWT.** The session holds only the user id. Every request reads roles from Membership.
3. **A GitHub user with no Membership** signs in with `orgId`/`role` set to null and sees `NoAccess`. An org admin grants roles later (story 5, not in this issue).
4. **No-database mode** (no `DATABASE_URL`): no adapter, GitHub is off, and demo sign-in uses the in-memory user repository. The app and the test suite still run without Postgres.
5. **Protected path:** only `/organizer/**` for now. `/shifts` and `/` stay public. The volunteer view adds its own path to `protected-paths.ts` when it lands.
6. **Only needed fields reach the client:** the session object exposes `user.id` and `user.name`. Pages get `CurrentUser` on the server only.

### What #12 (`requireRole`) builds on

- `getCurrentUser()` is the single source of identity. It returns `null` when signed out, and its `memberships` come straight from the Membership table on each request.
- `requireRole(orgId, roles)` can be a thin wrapper: call `getCurrentUser()`, find the membership for `orgId`, and throw a 403 error (signed out → 401/redirect) when the role is missing. Reuse `UserRepository` rather than adding a second Membership query.
- `organizer-service.ts` already checks `canManageEvents` against the event's stored `orgId`. #12 can switch it to `requireRole` without changing the Server Actions.
- The proxy here only checks sign-in. Role enforcement stays on the server in #12, as OWASP A01 requires.
- The test seam (`vi.mock("@/lib/auth/session")`) lets #12's tests sign in as any role or as nobody, including the "volunteer can't create a shift through the Server Action" case.

## TDD steps

Every new module first lands as a stub that throws `not implemented`, together with its failing tests (one `test:` commit). Then the `feat:` commit makes them pass.

**Unit: `tests/unit/demo-accounts.test.ts`**
1. accepts each of the three demo ids
2. rejects an unknown id, a non-demo seeded id (`vol-ben`), an empty string, a number, `null`, and an object (`it.each`)
3. demo login is enabled only when `AUTH_DEMO_LOGIN` is exactly `"true"`

**Unit: `tests/unit/authorize-demo.test.ts`** (in-memory repo injected)
4. returns `{ id, name, email }` for a valid demo id when enabled
5. returns null when demo login is disabled
6. returns null for an invalid id without querying the repository
7. returns null when the id is valid but the user row is missing

**Unit: `tests/unit/permissions.test.ts` (extend)**
8. `toCurrentUser` sets `orgId`/`role` from the only membership
9. picks ORG_ADMIN over ORGANIZER over VOLUNTEER when there are several, ties broken by orgId
10. sets `orgId` and `role` to null when there are no memberships, and keeps `memberships` empty
11. does not mutate its input

**Unit: `tests/unit/protected-paths.test.ts`**
12. redirects a signed-out visit to `/organizer` and to `/organizer/events/x` to `/signin` with an encoded `callbackUrl` that includes the query string
13. does not redirect a signed-in visit
14. does not redirect public paths (`/`, `/shifts`, `/signin`, `/api/auth/session`, and `/organizers`, a lookalike prefix)

**Unit: `tests/unit/auth-callbacks.test.ts`**
15. `jwt` copies `user.id` to `token.sub` on sign-in and leaves an existing token unchanged after that
16. `session` exposes only `user.id` and `user.name`, never email, image or roles

**Unit: `tests/unit/current-user.test.ts` (rewrite; mocks `@/lib/auth/session`)**
17. returns null when signed out
18. returns the organizer with `orgId: "org-demo"`, `role: "ORGANIZER"` and their memberships when signed in as `user-organizer`
19. returns the volunteer and org admin likewise (`it.each`)
20. returns null when the session id has no user row

**Integration: `tests/integration/user-repositories.test.ts`**
21. in-memory `findCurrentUser` returns memberships for a seeded user and null for an unknown id
22. Prisma `findCurrentUser` (fake client slice) queries by id, selects only `id`, `name` and `memberships.orgId/role`, and maps through `toCurrentUser`

**Integration: `tests/integration/signin-page.test.tsx`** (`renderToStaticMarkup`)
23. renders the three demo buttons with names and role labels when demo login is on
24. hides the demo buttons when it is off, and shows the GitHub button only when `AUTH_GITHUB_ID` is set

**Integration: existing tests that used `DEMO_USER_ROLE`**
25. `organizer-actions.test.ts` and `organizer-event-page.test.tsx` mock `@/lib/auth/session` to sign in as `vol-ana` instead of stubbing the env var. Every existing assertion stays the same.
26. `organizer layout` shows a Sign out control when signed in

Not unit-tested (thin wiring, checked by hand): `auth.ts` config assembly, `proxy.ts`, the `[...nextauth]` route, and the migration SQL. The logic they call is covered by the steps above, which should keep touched-code coverage above 70%.

### Commits

1. `docs: add auth sign-in plan (#11)`: this file. **Stop here for review.**
2. `chore: add next-auth and @auth/prisma-adapter (#11)`, after you approve the dependencies.
3. `feat: add Auth.js tables migration (#11)`: schema and a new migration, after partner A agrees to the `User` relation fields.
4. `test: add failing tests for sign-in and getCurrentUser (#11)`: stubs and tests 1–26. Red for the expected reasons.
5. `feat: sign in with Auth.js demo accounts and GitHub (#11)`: green.
6. `refactor: …` if needed.
7. `docs: update CLAUDE.md and .env.example for Auth.js (#11)`: replace the "Auth stub" bullet, remove `DEMO_USER_ROLE`, document the env vars and the `@/lib/auth/session` test seam, and add an OWASP note on the demo flag.

## Verification

- `npm test`, `npx tsc --noEmit`, `npm run lint` are clean. `npm run test:coverage` shows ≥ 70% on touched files.
- Local with DB: `npm run db:migrate`, `npm run db:seed`, `npm run dev`. Visiting `/organizer` signed out redirects to `/signin`. Each demo button lands with the right role badge (the volunteer sees `NoAccess`). Sign out works. GitHub sign-in creates a `User` and an `Account` row, and the user has no role.
- Local without `DATABASE_URL`: demo sign-in still works against in-memory data.
- Vercel: set the env vars above, redeploy, and repeat the redirect, the demo buttons and GitHub sign-in on the production URL.
