# HW5 Retrospective: /review Skill + GitHub MCP

## 1. How did the custom skill change my workflow?

Before HW5, reviewing a change meant typing the same reminders into a prompt every time: re-read the PRD conflict rules, remember that shifts are half-open `[start, end)`, check that business logic stays in `src/lib/domain/`, and remember to run tests, `tsc` and lint. I often forgot one of them. The `/review` skill packages all of that into one command with a scope argument (`/review main..HEAD`, `/review --staged`, or a single PR range), so every review checks the same rules in the same order.

The most useful part was iterating on it with real tasks. I ran v1 on two real changes: the merged conflict-detection PR from HW4 and a new feature I built during HW5 (a double-booking warning badge on `/shifts`). v1 found real things, but its weaknesses were obvious:

- **It was not independent.** On task 2 I ran `/review` in the same session that wrote the feature, and v1 opened its report with "I wrote this diff in the previous turn, so this isn't an independent review." It also reported "63 tests pass" from the previous turn instead of running anything.
- **Checks were partial.** On task 1 it ran only the conflict test file, not the full suite, `tsc` or lint.
- **No TDD check.** The HW4 PR has a clear `test(red)` → `feat(green)` → `refactor` history, and v1 never looked at it.
- **Inconsistent output.** Each run had a different shape, a long "everything that passed" section, and no real severity scale.

v2 fixed each of these with a specific change: `context: fork` so the review runs in a separate agent with no memory of writing the code; a mandatory step that runs `npm test`, `tsc --noEmit` and lint in that run; a "TDD evidence" section that checks commit order; and a fixed report template with Blocker / Major / Minor and `file:line` for every finding. I also added `disallowed-tools: Edit Write` so a review can never change code.

The difference showed up immediately. On task 1, v2 ran as a background agent, ran all three checks (63 tests), confirmed every green commit had a red commit before it, and reported two focused minor findings. On task 2 it caught something v1 could not see at all: my feature commit `d64f758` added the domain function, the UI badge and their tests in one commit, so the history shows no failing test before the code. It also found a real React key collision risk (`shift-table.tsx:75`). It was not strictly better everywhere: v1 had flagged a missing UI test for cancelled shifts that v2 skipped, which taught me that tighter instructions can also narrow what the model looks at. Reviews that used to need several prompts now take one command and about 30 to 50 seconds.

## 2. What did MCP integration enable that wasn't possible before?

The instructor asked for an MCP server different from the one our P3 team shares, so for HW5 I connected the GitHub MCP server (`claude mcp add --transport http github … --scope project`, with the token read from a `GITHUB_PAT` environment variable so `.mcp.json` contains no secret).

Before, a review report stayed in my terminal. Sharing it meant opening the browser, creating a PR by hand, pasting the report, and manually filing issues. With GitHub MCP the whole loop happened inside Claude Code:

1. Claude checked that no PR existed for my branch and opened draft [PR #3](https://github.com/alexanderperkins/shift_scheduler/pull/3) with a per-commit description.
2. `/review main..HEAD --post 3` ran the v2 skill and posted the full report as a PR comment, rendered on GitHub as tables.
3. One more prompt turned the single Major finding into [Issue #4](https://github.com/alexanderperkins/shift_scheduler/issues/4), with `file:line`, the problem, the fix and links back to the review, and Claude commented on the PR with the issue link after checking for duplicates.

This connected Part 1 and Part 2: the skill's `--post` option exists because of the MCP, and the MCP demo is useful because the skill produces structured findings worth tracking. It also made Claude aware of GitHub state (existing PRs, existing issues) before acting, which I used to check by hand.

There were costs. Setup on Windows needed `claude.cmd` because PowerShell blocks `claude.ps1`, the project server needs a one-time approval, and a classic `repo` token is broad, so I limited it to 30 days. Because this is a shared team repo, I kept the PR as a draft and limited the skill to a single comment, with no approvals, merges or labels.

## 3. What would I build next?

- **Skill v3.** Run the checks on the reviewed commit in a temporary git worktree rather than the branch tip; make "any Major means REQUEST CHANGES"; add bare command forms to `allowed-tools` to avoid permission prompts; ask for UI-level tests of PRD edge cases; read the repo name from `git remote` instead of hard-coding it.
- **Hooks.** A pre-commit hook that runs `npm test && npx tsc --noEmit`, and a hook that warns when a `feat:` commit is made without a preceding `test:` commit. That would have prevented the Major finding on my own feature.
- **Sub-agents.** A dedicated security-review sub-agent for the OWASP notes in CLAUDE.md (access control and data exposure will matter once P3 adds roles), which `/review` could delegate to.
- **More skills and MCP servers.** An `/add-feature` skill that enforces Plan → red commit → green commit → refactor, and a Postgres MCP once P3 adds the database, so Claude can check schema and queries against real data.

## Key takeaways

- Iterating a skill on real tasks exposed problems I would not have predicted, especially self-review in the same session.
- Small, concrete prompt changes (fork context, mandatory checks, fixed template) changed the output more than longer instructions would have.
- An MCP server is most valuable when it carries a skill's output to where the team works.
