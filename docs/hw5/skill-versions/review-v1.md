---
name: review
description: Review the current code changes in shift_scheduler against CLAUDE.md, the PRD and the TDD rules, and report problems. Use when the user asks to review a diff, branch or commit range.
argument-hint: "[git range, e.g. main..HEAD] (optional)"
disable-model-invocation: true
---

# /review (v1)

You are reviewing code changes in the Event Shift Scheduler repo.

## What to review

- If the user passed an argument, review `git diff $ARGUMENTS`.
- Otherwise review the uncommitted changes: `git diff HEAD`.

Read the changed files in full where you need context.

## What to check

1. **PRD rules** (`docs/PRD.md`): staffing status, conflict rules (half-open `[start, end)`, back-to-back is not a conflict, cancelled shifts ignored), field names.
2. **Architecture** (`CLAUDE.md`): business rules only in `src/lib/domain/`, pure functions with no mutation, data access through `src/lib/repositories/`, thin UI.
3. **Code conventions**: no `any`, named exports, kebab-case files, `@/*` imports.
4. **Tests**: every new behavior has a test in `tests/`. Edge cases from CLAUDE.md are covered.
5. **Security**: no `dangerouslySetInnerHTML`, no secrets, input validated at boundaries.

## Output

Write a list of findings. For each finding give the file, what is wrong, and how to fix it. End with a one-line verdict: approve or request changes.
