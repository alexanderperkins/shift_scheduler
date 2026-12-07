---
name: tdd-feature
description: Build one ShiftSync feature with strict red-green-refactor TDD. Plans first, commits failing tests (with type-safe stubs) before implementation, pauses for review after the plan and after red, then implements, refactors, and verifies. Use when adding or changing domain logic or behavior described in the PRD.
argument-hint: "<feature to build, e.g. block a volunteer from signing up for overlapping shifts>"
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Edit, Write, Bash(npm test:*), Bash(npx vitest:*), Bash(npx tsc --noEmit:*), Bash(npm run lint:*), Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git add:*), Bash(git commit:*)
---

# /tdd-feature (v2)

Build this feature test-first: **$ARGUMENTS**

Follow CLAUDE.md throughout, especially the testing strategy, architecture decisions, and coding conventions. Work through the phases in order. There are two checkpoints where you must STOP and wait for me: after the plan (Phase 2) and after the red commit (Phase 3).

## Before every commit

Run `npx tsc --noEmit` and `npm run lint`. Both must be clean before you commit, including the red commit. If either fails, fix it first. Never bypass checks.

## Phase 1: Understand (no code yet)

- Read the parts of `docs/PRD.md` that relate to this feature.
- Read the related code in `src/lib/domain/` and `src/lib/repositories/`, and the related tests in `tests/`.
- If the feature is not described in the PRD, or a rule is ambiguous, ask me before planning. Offer options with a recommended choice.

## Phase 2: Plan, then STOP (checkpoint 1)

- Write the plan to `docs/plans/<feature-name-in-kebab-case>.md`, using the same sections as the existing plans in `docs/plans/`: Context, Design, TDD steps, Verification.
- Add a "Decisions" list naming every choice you made that is not stated in the PRD or in my answers.
- The TDD steps must list each test case by behavior, including edge cases.
- Show me a short summary of the plan and the Decisions list, then STOP and wait for my approval.

## Phase 3: Red, then STOP (checkpoint 2)

1. Commit the approved plan: `docs: add <feature> plan`. If the plan adds or changes behavior rules, add them to `docs/PRD.md` in the same commit.
2. Create the production module with every planned export as a stub: the real name, parameters, and return type, with a body that throws `new Error("not implemented")`. Stubs keep `tsc` clean and make tests fail on behavior, not on a missing import.
3. Write only the tests from the approved plan. Unit tests go in `tests/unit/`, integration tests in `tests/integration/`.
4. Run the new test file with `npx vitest run <file>`. Every new test must fail because of the stub or a failed assertion. If any new test passes against the stub, explain why that is expected, or fix the test.
5. Print this summary in your reply (not only inside a tool call), so it is visible on screen:

        RED: <failing> of <total> new tests failing
        Reason: <one line, e.g. "not implemented" thrown by the stub>
        Passing against the stub: <none, or each test name with the reason>

6. Run the pre-commit checks, then commit the tests and stubs together: `test: add failing tests for <feature>`.
7. STOP. Show the RED summary and wait for me to say "continue".

## Phase 4: Green

- Replace the stubs with the minimum code needed to make the failing tests pass.
- Run the new test file, then the full suite with `npm test`. Everything must pass.
- Print this summary in your reply:

        GREEN: <passing> of <total> new tests passing
        Suite: <before> tests before, <after> tests now, all passing

- Run the pre-commit checks, then commit: `feat: <feature>`.

## Phase 5: Refactor

- With the tests green, improve naming, remove duplication, and simplify. Run `npm test` after each change.
- If you refactor, run the pre-commit checks, then commit: `refactor: <what changed>`. If nothing is worth changing, say "refactor skipped" and why.

## Phase 6: Verify, update status, and report

- Run `npm test`, `npx tsc --noEmit`, and `npm run lint`.
- If this feature changes what is done or not started, update the Status line in CLAUDE.md and commit: `docs: update CLAUDE.md status for <feature>`.
- Report:
  - the plan file path
  - the commits made (`git log --oneline` for this feature)
  - the RED and GREEN summaries
  - the test count before and after
  - the files created or changed
  - any open questions or follow-up work
- End by reminding me to save the session with `/export <path>`, sent as a message on its own.

## Constraints

- One feature per run.
- Never modify, skip, or delete an existing test to make the suite pass. If an existing test looks wrong, stop and ask.
- Do not add dependencies, a database, or auth.
- Business rules go in `src/lib/domain/` only, never in components or route files.
- Never commit when `tsc` or lint fails, the red commit included. That is what the stubs are for.
- Git: commit only on the current branch. Never push, create or switch branches, merge, rebase, or touch pull requests or issues.