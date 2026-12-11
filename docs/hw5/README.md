# HW5: Custom Skill + MCP Integration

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