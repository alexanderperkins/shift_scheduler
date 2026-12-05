# /review Skill: v1 → v2 Iteration Log

Skill file: `.claude/skills/review/SKILL.md` (current = v2)
Archived versions: [`skill-versions/review-v1.md`](skill-versions/review-v1.md), [`skill-versions/review-v2.md`](skill-versions/review-v2.md)

## Why /review
The scheduler's correctness depends on a few easy-to-break rules (half-open `[start, end)` intervals, cancelled shifts ignored, staffing thresholds) and on strict test-first TDD. A repeatable review command checks every change against the PRD, CLAUDE.md and the TDD rules the same way each time.

## Real tasks used for testing
| # | Task | Command | Why it is a real task |
|---|---|---|---|
| 1 | Review the merged conflict-detection feature (PR #2) | `/review 57081b8^1..57081b8` | Real HW4 feature with domain logic + tests |
| 2 | Review the new double-booking warning on `/shifts` | v1: `/review` (uncommitted, same session that wrote the code) · v2: `/review main..HEAD` | Next P3 feature, built test-first during HW5 (commit 877291e) |

## v1 observations

### Task 1 (`/review 57081b8^1..57081b8`)
- Scope: correct. `$ARGUMENTS` was substituted; it read `conflicts.ts` and `conflicts.test.ts` in full and only scanned docs/session logs (screenshots not opened).
- Checks: partial. It ran 3 shell commands and reported "conflict tests pass (21 of 21)", but did not run the full `npm test`, `npx tsc --noEmit` or `npm run lint`.
- Findings: 3, all "minor", all with file:line (`conflicts.ts:57` in-place `.sort()`, `conflicts.ts:44` loop could break early, `conflicts.test.ts:5-10` no cross-midnight test).
- Missed: TDD commit order was not checked, although the range contains `test(red)` → `feat(green)` → `refactor` commits.
- Format: a long "Checks that passed" section before the findings, no severity scale beyond "minor". Verdict: approve.
- It also had to correct an earlier no-argument run where the `git diff $ARGUMENTS` line looked empty: v1 gives no clear rule for the no-argument case.
- Evidence: `session-logs/hw5-03-v1-task1-report.png`, `session-logs/hw5-03-v1-task1.txt`

### Task 2 (`/review` on uncommitted changes)
- Independence: the review ran in the same session that wrote the code, and v1 itself opened with "I wrote this diff in the previous turn, so this isn't an independent review."
- Checks: it ran only 2 shell commands; "63 tests, tsc and lint pass" was carried over from the previous turn rather than re-run.
- Findings: 4, with file:line. One real gap (no UI test that a cancelled shift gets no badge, a CLAUDE.md edge case), one forward-looking access-control risk (badge shows volunteer ids, P3 needs role gating), two nits. Verdict: request changes.
- Format: different from task 1 (findings first, then "Checked, no issues"); severity mixed into the text ("(nit)").
- Evidence: `session-logs/hw5-04-v1-task2-report.png`, `session-logs/hw5-04-v1-task2.txt`

## Problems → changes in v2
| # | Problem seen in v1 (evidence) | Root cause in v1 prompt | Change in v2 |
|---|---|---|---|
| 1 | Self-review in the authoring session, admitted as not independent (task 2) | Skill runs inline with the whole conversation | `context: fork` + `agent: general-purpose`: runs in a subagent with no prior conversation |
| 2 | Checks partial or reused from an earlier turn (tasks 1, 2) | No instruction to run checks | Step 2: always run `npm test`, `tsc --noEmit`, `lint` in this invocation; a failure is a Blocker |
| 3 | TDD commit order not checked (task 1) | Tests only checked for existence | Step 3.3 "TDD evidence": report `test(red)` → `feat(green)` order for commit ranges |
| 4 | Different report shape each run, no severity scale (tasks 1, 2) | Output section was one loose sentence | Fixed report template, Blocker / Major / Minor, max 10 findings, no praise section |
| 5 | Unclear behaviour with no argument (task 1 correction) | Only "if argument… otherwise…" | Scope table (empty / `--staged` / range), injected `!git status` and `!git log` |
| 6 | Report stays in the terminal | No output channel | Optional `--post <PR>`: post the report as a PR comment via GitHub MCP (Part 2) |
| 7 | Risk of editing code during review | Read-only not stated | Read-only rule + `disallowed-tools: Edit Write NotebookEdit`; `allowed-tools` pre-approves read-only commands |

## v2 observations

### Task 1 (`/review 57081b8^1..57081b8`)
- Ran as a separate background agent (`@review`, 43s), not inside the main conversation.
- Ran `npm test` (63 passed, 7 files), `tsc --noEmit` and `lint` in this run.
- TDD evidence: confirmed every green commit for `shiftsOverlap` and `findConflicts` has a red commit before it, required edge cases are tested, no tests skipped or weakened.
- Findings: 2 minor with file:line (`conflicts.ts:57` in-place sort, `conflicts.ts:43` loop could break early). The v1 "cross-midnight test" nit was not repeated. Verdict: APPROVE.
- Caveat it reported itself: the checks ran on the current branch, not on the reviewed commit.
- Evidence: `session-logs/hw5-06-v2-task1-report.png`, `session-logs/hw5-06-v2-task1.txt`

### Task 2 (`/review main..HEAD`)
- Ran as a background agent (32s) after `/clear`, so independent of the session that wrote the feature.
- Ran all three checks (63 tests, tsc, lint clean); "Posted to PR" correctly reported as not requested.
- Findings: 1 Major: no test-first evidence in history, because `d64f758` adds `conflictsByShift`, the badges, the seed shift and their tests in one commit (v1 could not see this, it only looked at the uncommitted diff). 1 Minor: React key at `shift-table.tsx:75` joins two hyphenated ids with `-`, so two different pairs could collide (new, real issue v1 missed).
- Missed compared with v1: the missing UI test for "cancelled shift gets no badge"; v2 judged the domain-level `findConflicts` tests sufficient.
- Verdict: APPROVE WITH NITS, although it raised a Major (the verdict rule only forbids the opposite case).
- Evidence: `session-logs/hw5-07-v2-task2-report.png`, `session-logs/hw5-07-v2-task2.txt`

## v1 vs v2 results
| Metric | v1 task 1 | v2 task 1 | v1 task 2 | v2 task 2 |
|---|---|---|---|---|
| Independent of authoring session | n/a | yes (forked agent) | no | yes (forked agent, after /clear) |
| Ran test/tsc/lint in this run | partial (1 test file) | yes, all 3 | no (reused) | yes, all 3 |
| Findings (Blocker/Major/Minor) | 0/0/3 | 0/0/2 | unlabelled, 1 gap + 3 nits | 0/1/1 |
| Findings with file:line | 3/3 | 2/2 | 4/4 | 2/2 |
| TDD order checked | no | yes | n/a | yes (found a gap) |
| Verdict | approve | APPROVE | request changes | APPROVE WITH NITS |
| Approx. time | n/a | 43s | 27s | 32s |

## What I'd change in v3
- Run the checks on the reviewed commit (e.g. in a temporary git worktree), not on whatever is checked out.
- Make the main thread relay the agent's report verbatim in the fixed template, and never offer to fix code.
- Tie the verdict to severity: any Major means REQUEST CHANGES; APPROVE WITH NITS only with Minors.
- Add bare command forms to `allowed-tools` (`Bash(npm test)`, `Bash(npm run lint)`) so no permission prompt appears.
- Ask for UI-level tests of PRD edge cases (e.g. a cancelled shift shows no badge), not only domain tests.
- Read the repo name from `git remote` instead of hard-coding it for `--post`.
