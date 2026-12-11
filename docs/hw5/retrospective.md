# HW5 Retrospective: /tdd-feature skill and Playwright MCP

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