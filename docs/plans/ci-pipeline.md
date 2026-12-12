# Plan: CI pipeline (GitHub Actions) + Vercel deploys

Issue: #15 "CI/CD: GitHub Actions and Vercel deploys" (Sprint 1, label `ci-cd`). Branch: `issue-15-ci-pipeline`.

## Context

Acceptance criteria from the issue:

1. A workflow on PRs and pushes to `main` runs: ESLint + Prettier check, `tsc --noEmit`, Vitest with coverage (**fails under 70%**), and `npm audit --audit-level=high`.
2. Branch protection: PRs can't merge unless CI passes.
3. A Vercel preview deploy for each PR and a production deploy on merge to `main`, with `prisma migrate deploy` run before the production build.
4. Production uses the Neon `production` branch. Env vars live only in Vercel. The production URL and a CI badge go in the README.

The Definition of Done also asks for a failing test committed before the implementation, lint and tsc clean, CI green, and the AI disclosure in the PR body.

**What the repo has today (checked on this branch):**
- Workflows: `claude.yml` (review on `@claude`) and `gitleaks.yml`. **This plan doesn't change either one.**
- Scripts: `lint` (`eslint`), `test`, `test:coverage`, and `postinstall` (`prisma generate`). There is **no** `typecheck` or `format` script, **no** Prettier dependency or config, no coverage threshold in `vitest.config.mts`, and no `.nvmrc` or `engines` field.
- Local Node is v24.16.0.
- Baseline: 279 tests pass and 1 is skipped. Coverage is 84.9% statements, 80.6% branches, 83.2% functions and 84.5% lines, so a 70% threshold passes today. `npm audit --audit-level=high` finds 0 vulnerabilities.
- **CI needs no database.** `src/lib/repositories/index.ts` uses in-memory repos when `DATABASE_URL` is unset. The only real-DB test (`prisma-shift-repository.db.test.ts`) is `skipIf(!TEST_DATABASE_URL)`. `prisma generate` (postinstall) doesn't connect, because `prisma.config.ts` falls back to `""`.
- The git-based tests (`secretlint-staged`, `guard-protected-files`) build their own temp repos and pass `-c user.name/-c user.email` where they commit, so they can run on a clean runner.
- A stray local `package-lock.json` change (`dev` → `devOptional`) was reverted before this work started. `npm ci` in CI requires the lockfile to match `package.json`.

Out of scope: Playwright and E2E jobs (a later PR), a `next build` job (Vercel builds every PR), and any change to `claude.yml` or `gitleaks.yml`.

## Design

### 1. Repo additions

| File | Change |
|---|---|
| `package.json` | Add devDependency `prettier` (exact `3.x` pin). Add scripts `"typecheck": "next typegen && tsc --noEmit"` (a fresh checkout has no `.next/` route types such as `LayoutProps`, so tsc alone fails in CI), `"format": "prettier --write ."`, `"format:check": "prettier --check ."`, and `"build:vercel"` (see §3). Add `"engines": { "node": ">=24" }`. |
| `.prettierrc.json` | Match the current code style so the first format pass changes little: `{ "printWidth": 100, "semi": true, "singleQuote": false, "trailingComma": "all" }`. |
| `.prettierignore` | `node_modules`, `.next`, `out`, `build`, `coverage`, `src/generated`, `package-lock.json`, `prisma/migrations`, `next-env.d.ts`, `*.md` (see open question 1). |
| `.nvmrc` | `24`. The workflow reads it through `node-version-file`, so CI and local use the same major version. |
| `vitest.config.mts` | Add `coverage.thresholds: { statements: 70, branches: 70, functions: 70, lines: 70 }`, so `vitest run --coverage` exits non-zero under 70%. Keep the current `include`/`exclude` and add `"json-summary"` to the reporters for the CI job summary. |
| `CLAUDE.md` | Commands: add `npm run typecheck`, `npm run format`, `npm run format:check`. Tech stack: Prettier is installed, CI is described. Hooks table: the PostToolUse hook note says "Prettier is not installed, so there is no format step yet." Update the note only. Adding a format step to the hook is a separate change. |
| `README.md` | CI badge at the top (`actions/workflows/ci.yml/badge.svg?branch=main`) and a "Production" line with the Vercel URL, filled in once Vercel is set up. |

No ESLint change is needed. `eslint-config-next` has no stylistic rules that fight Prettier, so `eslint-config-prettier` isn't added (one dependency fewer).

**Formatting churn:** the first `npm run format` touches many files. It goes in its own `style: apply prettier` commit with no logic changes, so the review diff stays readable. That commit's SHA can go in a `.git-blame-ignore-revs` file.

### 2. Workflow: `.github/workflows/ci.yml`

```yaml
name: CI
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
```

Four parallel jobs on `ubuntu-latest`. Each one runs `actions/checkout@v4`, then `actions/setup-node@v4` (`node-version-file: .nvmrc`, `cache: npm`), then `npm ci`. `npm ci` runs `postinstall` → `prisma generate`, which `tsc` and the tests need. No job sets `DATABASE_URL`, and the workflow uses no secrets.

| Job id (= required check name) | Steps |
|---|---|
| `lint` | `npm run lint`, then `npm run format:check` |
| `typecheck` | `npm run typecheck` |
| `test` | `npm run test:coverage`. Write `coverage/coverage-summary.json` to `$GITHUB_STEP_SUMMARY`. Upload `coverage/` with `actions/upload-artifact@v4` (`if: always()`, 7-day retention). |
| `audit` | `npm audit --audit-level=high`. This job skips `npm ci` because audit only needs the lockfile, so it is the fastest job. |

The jobs use short, stable ids, so branch protection can require them by name. `npm audit` fails the job only on high or critical advisories.

### 3. `prisma migrate deploy` before the production build

Add the `build:vercel` script, which runs `scripts/vercel-build.mjs`. The script runs `prisma migrate deploy` **only when `VERCEL_ENV === "production"`**, then runs `next build`. Preview builds skip migrations, so a PR can never migrate the production database. In Vercel, set the Build Command to `npm run build:vercel` (manual step below). `npm run build` stays plain `next build` for local use.

The script exports a pure function, `buildSteps(env): string[][]`, plus a thin entry point, the same pattern as `.claude/hooks/`. That makes the production/preview branching unit-testable. `scripts/**/*.mjs` is already in the coverage `include`.

## TDD steps (red → green → refactor, one commit each)

1. **Red:** `tests/integration/ci-config.test.ts` reads `package.json`, `vitest.config.mts` (via import) and `.github/workflows/ci.yml` (as text, no YAML dependency). It asserts:
   - the `typecheck`, `format:check` and `build:vercel` scripts exist
   - the coverage thresholds are ≥ 70
   - the workflow triggers on `pull_request` and on `push` to `main`
   - the workflow has jobs `lint`, `typecheck`, `test` and `audit` with the expected commands
   - the workflow has no `DATABASE_URL`

   Also add `tests/unit/vercel-build.test.ts`: production → `[migrate deploy, next build]`, preview or development → `[next build]` only. Run both and confirm they fail because the files are missing. Commit as `test:`.
2. **Green:** add Prettier, the config files, the scripts, `.nvmrc`, the thresholds, `ci.yml` and `scripts/vercel-build.mjs`. Commit as `chore:`/`ci:`.
3. **Format:** run `npm run format` and commit as `style:` on its own.
4. **Verify locally:** `npm run lint && npm run format:check && npm run typecheck && npm run test:coverage && npm audit --audit-level=high`.
5. **Docs:** update CLAUDE.md and the README badge. Commit as `docs:`.
6. Push and open the PR (template, `Closes #15`, P3 requirements, AI disclosure), then confirm all four checks are green on the PR.

## Manual setup (Alex, by hand)

### Branch protection (GitHub → Settings → Branches → rule for `main`)
- Require a pull request before merging, with 1 approval (the partner's review).
- Require status checks to pass, and require the branch to be up to date. Required checks: `lint`, `typecheck`, `test`, `audit` and `scan` (gitleaks). A check only appears in the picker after it has run once, so do this after the first PR run.
- Optionally block force pushes and deletions.

### Neon
- Create (or confirm) a `production` branch in the Neon project. Copy its **pooled** connection string (for `DATABASE_URL`) and its **direct** connection string (for `DIRECT_URL`).

### Vercel
1. Import `alexanderperkins/shift_scheduler` as a new project. Framework preset: Next.js. Root directory: `/`.
2. **Settings → Build & Development:** Build Command `npm run build:vercel`. Leave Install Command at the default (`npm install` runs `postinstall` → `prisma generate`). Node.js version 24.x.
3. **Settings → Git:** Production Branch `main`. Vercel then deploys every PR branch as a Preview (and comments the URL on the PR) and every push to `main` as Production. No GitHub Actions deploy step is needed.
4. **Settings → Environment Variables:**

   | Variable | Production | Preview | Development |
   |---|---|---|---|
   | `DATABASE_URL` | Neon `production` **pooled** URL | unset → previews use the in-memory seed data | unset |
   | `DIRECT_URL` | Neon `production` **direct** URL (used by `prisma migrate deploy`) | unset | unset |
   | `DEMO_USER_ROLE` | optional, default `ORGANIZER` | optional | optional |

   Never use the `NEXT_PUBLIC_` prefix for these. Keep the values only in Vercel and in your local `.env`, never in the repo or in GitHub secrets (CI doesn't need them).
5. Optional: under **Deployment Protection**, choose whether previews need a Vercel login.
6. After the first production deploy, copy the production URL into the README.

## Decisions (from review)

1. **Markdown in Prettier:** not formatted. `*.md` stays in `.prettierignore`.
2. **Preview database:** previews stay on in-memory data. No Neon–Vercel integration.
3. **Required checks:** gitleaks `scan` is required too, alongside `lint`, `typecheck`, `test` and `audit`.
4. **The stray `package-lock.json` change:** reverted, not committed.
