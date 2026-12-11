# /tdd-feature changelog

## v2

Based on the v1 run on task 1, hours calculation (commits 877b556 to 2dcc485; evidence in `docs/hw5/session-logs/v1-*`).

| Problem observed in v1 | Change in v2 |
|---|---|
| The red commit broke the repo rule that `tsc` must be clean before every commit: the tests imported `service-hours.ts`, which did not exist yet. | Phase 3 creates type-safe stubs that throw "not implemented", and a "Before every commit" section requires clean `tsc` and lint on every commit, red included. |
| Claude improvised a temporary stub to check that tests failed on their assertions. It worked, but it was not in the skill, so another run might skip it. | The stub step is now part of the skill, and any test that passes against the stub must be explained. |
| After plan approval, red, green, and refactor ran in about 2 minutes with no pause. I never reviewed the failing tests before implementation began. | A second checkpoint: Claude stops after the red commit and waits for "continue". |
| The failing test output was hidden behind "Ran 1 shell command", which made red evidence hard to see and screenshot. | Claude prints RED and GREEN summary blocks in its reply, and repeats them in the final report. |
| Claude decided on its own to commit the plan, add rules to the PRD, and update the CLAUDE.md status. The choices were good but not specified. | These are now explicit steps with set commit messages. |
| `tsc` and lint ran only once, at the end. | They run before every commit. |
| Claude made 4 choices the plan did not ask about. It listed them well, but nothing required that. | The plan must include a "Decisions" list of every choice not stated in the PRD or my answers. |
| My `/export` failed because it was sent along with pasted text. | The final report reminds me to send `/export` as a message on its own. |

Kept from v1: Phase 1 questions before planning, the existing plan format, the stop for plan approval, and the final report.

## v1

First version (commit ab68232). Copy kept at `versions/SKILL.v1.md`.