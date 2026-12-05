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
- Evidence: `session-logs/hw5-03-v1-task1-report.png`, `session-logs/v1-task1.txt`

### Task 2 (`/review` on uncommitted changes)
- Independence: the review ran in the same session that wrote the code, and v1 itself opened with "I wrote this diff in the previous turn, so this isn't an independent review."
- Checks: it ran only 2 shell commands; "63 tests, tsc and lint pass" was carried over from the previous turn rather than re-run.
- Findings: 4, with file:line. One real gap (no UI test that a cancelled shift gets no badge, a CLAUDE.md edge case), one forward-looking access-control risk (badge shows volunteer ids, P3 needs role gating), two nits. Verdict: request changes.
- Format: different from task 1 (findings first, then "Checked, no issues"); severity mixed into the text ("(nit)").
- Evidence: `session-logs/hw5-04-v1-task2-report.png`, `session-logs/v1-task2.txt`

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

## v1 vs v2 results
| Metric | v1 task 1 | v2 task 1 | v1 task 2 | v2 task 2 |
|---|---|---|---|---|
| Independent of authoring session | n/a | | no | |
| Ran test/tsc/lint in this run | partial (1 test file) | | no (reused) | |
| Findings (Blocker/Major/Minor) | 0/0/3 | | ~0/1/3 (unlabelled) | |
| Findings with file:line | 3/3 | | 4/4 | |
| TDD order checked | no | | n/a | |
| Verdict | approve | | request changes | |
| Approx. time | | | 27s | |

## What I'd change in v3
