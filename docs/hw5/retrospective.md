# /review Skill + GitHub MCP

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


# /tdd-feature skill and Playwright MCP

Alex Perkins · ShiftSync (`shift_scheduler`) · branch `hw5/tdd-skill-mcp`

## How the custom skill changed my workflow

In the previous HW4, I ran TDD by hand. I asked for a plan, reminded Claude to write failing tests first, retyped the same constraints every session, and took screenshots at each phase. The `/tdd-feature` skill packages that whole process into one command: understand, plan, red, green, refactor, verify, and report, with my repo's rules built in.

What became easier:

- **Starting a feature.** One line kicks off the whole workflow. Phase 1 also caught gaps in my PRD before any code existed. Hours tracking wasn't in the PRD at all, so Claude asked four questions (what "confirmed" means, clamping to the shift window, cancelled shifts, units). For blocking signups, it noticed the request conflicted with PRD story 3, where organizers only get a warning, and asked instead of quietly changing it.
- **Proving TDD.** Both features have the failing tests committed before the implementation (e.g. reference `07fdebb` before `4fa5785`, and `30b5a84` before `5d16014`). The suite grew from 53 to 73 to 96 tests.
- **Keeping docs in sync.** The PRD and the CLAUDE.md status line were updated as part of each run instead of altogether later on.

**v1 to v2.** The v1 run on hours calculation worked, but it exposed real gaps (all listed in `.claude/skills/tdd-feature/CHANGELOG.md`). The red commit broke my own rule that `tsc` must be clean before every commit, because the tests imported a module that didn't exist yet. Claude improvised a temporary stub to check the failures, which was smart but not repeatable. Worst of all, after I approved the plan, red, green, and refactor ran in about two minutes with no pause so it was difficult or annoying to review the tests before the implementation was written as I had to go back and look for it manually.

v2 adds type-safe stubs, `tsc` and lint before every commit, a second checkpoint after the red commit, visible RED and GREEN summaries, and a required "Decisions" list in the plan. On the signup feature, v2 stopped at both checkpoints, committed 23 failing tests with a clean `tsc`, and listed 8 decisions for me to review, including the order in which block reasons win. The biggest lesson: the human checkpoints matter more than the speed. v1 was faster, but I was mostly rubber-stamping.

v2 isn't perfect either. Its final report skipped the `/export` reminder I added, and it tried to edit the PRD with a Python script without Python. It recovered on its own by switching tools and amending the commit, but both point to a v3.

## What the MCP integration enabled

Before Playwright MCP, Claude's only way to check the UI was Vitest rendering pages to HTML in Node. That proves the right labels are in the markup, but nothing about what a user would see.

With Playwright MCP, Claude opened `/shifts` in a real browser (Edge), followed the link from the home page, and checked all 5 rows against the seed data and staffing rules (all correct). It confirmed UTC times convert to local time (13:00Z shows as 8:00 AM), checked for console errors, resized to 375px, measured the Time column at about 51px, and flagged that cancelled rows fall below WCAG AA contrast. That's 5 usability issues that none of our 96 tests could catch (details in `mcp-demo-findings.md`).

The setup taught me something too. Project-level servers in `.mcp.json` need explicit approval, which makes sense since a cloned repo could otherwise run anything. Windows needs `cmd /c` to launch `npx`. And when Chrome turned out to be missing, Claude diagnosed it and offered three fixes instead of failing.

I also checked the page myself and noticed something Claude didn't report: on a wide monitor the table stays at a fixed width and doesn't use the extra space, so the Time column stays cramped even when there's room. MCP gives Claude eyes, but its findings still need a human review.

## What I would build next

1. **Hooks.** A Stop hook that runs `npm test` and `tsc`, and a PostToolUse hook that lints on edit. That moves the rules my skill asks for into automation that can't be skipped, which is the natural next step after v2.
2. **E2E tests from MCP exploration.** P3 requires Playwright E2E tests. The MCP is great for exploring; the next step is turning what it checks into committed tests in `tests/e2e/` that run in CI.
3. **A security-reviewer sub-agent.** `checkSignup` deliberately leaves roles and ownership to the server boundary. When the signup Server Action lands, a sub-agent focused on access control (OWASP A01) should review it.
4. **Writer/reviewer with my partner's skill.** Yanli built a `/review` skill. Pairing it with `/tdd-feature` (one writes, the other reviews with C.L.E.A.R.) covers P3's writer/reviewer requirement.
5. **`/tdd-feature` v3.** Make it Windows-aware (built-in edit tools instead of scripts) and enforce the final handoff steps. We'll also make `.mcp.json` work on both Windows and macOS when we merge for P3.
