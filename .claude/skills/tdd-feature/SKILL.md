---
name: tdd-feature
description: Build one ShiftSync feature with strict red-green-refactor TDD. Plans first, commits failing tests before implementation, then implements, refactors, and verifies. Use when adding or changing domain logic or behavior described in the PRD.
argument-hint: "<feature to build, e.g. hours calculation from check-in and check-out>"
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Edit, Write, Bash(npm test:*), Bash(npx vitest:*), Bash(npx tsc --noEmit:*), Bash(npm run lint:*), Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git add:*), Bash(git commit:*)
---

# /tdd-feature

Build this feature test-first: **$ARGUMENTS**

Follow CLAUDE.md throughout, especially the testing strategy, architecture decisions, and coding conventions. Work through the phases in order and do not skip ahead.

## Phase 1: Understand (no code yet)

- Read the parts of `docs/PRD.md` that relate to this feature.
- Read the related code in `src/lib/domain/` and `src/lib/repositories/`, and the related tests in `tests/`.
- If the feature is not described in the PRD, or a rule is ambiguous, list your open questions and ask me before planning.

## Phase 2: Plan, then stop

- Write the plan to `docs/plans/<feature-name-in-kebab-case>.md`, using the same sections as the existing plans in `docs/plans/`: Context, Design, TDD steps, Verification.
- The TDD steps must list each test case by behavior, including edge cases.
- Show me a short summary of the plan, then STOP and wait for my approval. Do not write tests until I approve.

## Phase 3: Red

- Write only the tests from the approved plan. Unit tests go in `tests/unit/`, integration tests in `tests/integration/`.
- Run only the new test file with `npx vitest run <file>`.
- Confirm each test fails for the expected reason (the behavior is missing), not because of a typo, import path, or config error.
- Commit the tests alone: `test: add failing tests for <feature>`.

## Phase 4: Green

- Write the minimum code needed to make the failing tests pass.
- Run the new test file, then the full suite with `npm test`. Everything must pass.
- Commit: `feat: <feature>`.

## Phase 5: Refactor

- With the tests green, improve naming, remove duplication, and simplify.
- Run `npm test` after each change.
- If you refactor, commit: `refactor: <what changed>`. If nothing is worth changing, say "refactor skipped" and why.

## Phase 6: Verify and report

Run `npm test`, `npx tsc --noEmit`, and `npm run lint`, then report:

- the plan file path
- the commits made (`git log --oneline` for this feature)
- the test count before and after
- the files created or changed
- any open questions or follow-up work

## Constraints

- One feature per run.
- Never modify, skip, or delete an existing test to make the suite pass. If an existing test looks wrong, stop and ask.
- Do not add dependencies, a database, or auth.
- Business rules go in `src/lib/domain/` only, never in components or route files.
- Git: commit only on the current branch. Never push, create or switch branches, merge, rebase, or touch pull requests or issues.