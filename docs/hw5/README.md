# HW5: Custom Skill + MCP Integration

Branch: `hw5/review-skill-mcp` (kept separate from `main` on purpose)

## Part 1: Custom skill `/review`
- Skill (current, v2): [`.claude/skills/review/SKILL.md`](../../.claude/skills/review/SKILL.md)
- Versions: [v1](skill-versions/review-v1.md) · [v2](skill-versions/review-v2.md)
- v1 → v2 iteration log (observations, problems → changes, v1 vs v2 results, v3 ideas): [`skill-iteration.md`](skill-iteration.md)
- Real tasks: review of the conflict-detection PR (`57081b8`) and of the new double-booking warning feature (`d64f758`)
- Evidence: `session-logs/hw5-01` to `hw5-07` (screenshots) and the `.txt` session exports

## Part 2: MCP integration (GitHub MCP)
- Setup and demo documentation: [`mcp-setup.md`](mcp-setup.md)
- Config: [`.mcp.json`](../../.mcp.json) (token read from the `GITHUB_PAT` environment variable)
- Demo results: draft [PR #3](https://github.com/alexanderperkins/shift_scheduler/pull/3) with the posted `/review` report, and [Issue #4](https://github.com/alexanderperkins/shift_scheduler/issues/4)
- Evidence: `session-logs/hw5-09` to `hw5-15`

## Part 3: Retrospective
- [`retrospective.md`](retrospective.md)

---

Alex Perkins · ShiftSync (`shift_scheduler`) · branch `hw5/tdd-skill-mcp`

## Part 1: Custom skill `/tdd-feature`

- Skill (v2, current): `.claude/skills/tdd-feature/SKILL.md`
- Skill v1: `.claude/skills/tdd-feature/versions/SKILL.v1.md`
- What changed and why: `.claude/skills/tdd-feature/CHANGELOG.md`

| | Task | Commits (test before feat) | Evidence |
|---|---|---|---|
| v1 | Hours calculation | `07fdebb` test, `4fa5785` feat | `session-logs/v1-*` |
| v2 | Volunteer signup conflict block | `30b5a84` test, `5d16014` feat | `session-logs/v2-*` |

Plans: `docs/plans/hours-calculation.md`, `docs/plans/signup-conflict-block.md`

## Part 2: Playwright MCP

- Config: `.mcp.json` (project scope)
- Setup and how to reproduce: `mcp-setup.md`
- Demo findings (browser QA of `/shifts`): `mcp-demo-findings.md`
- Evidence: `session-logs/mcp-*`

## Part 3: Retrospective

- `retrospective.md`