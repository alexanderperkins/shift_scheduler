# PR review checklist

Used by the Claude Code GitHub Action (`.github/workflows/claude.yml`) when someone writes `@claude` on a pull request. It only reviews: the PR's code, and whether the PR meets the Project 3 requirements.

## Check

1. **Issue:** the PR closes an issue (`Closes #<n>`), and each of the issue's acceptance criteria is met.
2. **Code:** correct per `docs/PRD.md`, follows `CLAUDE.md` (business rules in `src/lib/domain/`, data access through repositories, no `any`), and no security problems (server-side role checks, input validation, no secrets).
3. **Tests:** failing tests were committed before the implementation, edge cases are tested, no skipped or weakened tests, coverage ≥ 70%, CI green.
4. **P3 requirements:** which Project 3 requirements the PR adds evidence for (hooks, skills, MCP, agents, TDD, CI/CD, security gates, auth/roles, deploy), and the PR body lists them under "P3 requirements covered" and has the AI disclosure (% AI, tool, human review).

## Format

```
## Review: PR #<n>

- Issue: ✅/⚠️/❌ …
- Code: ✅/⚠️/❌ …
- Tests: ✅/⚠️/❌ …
- P3 requirements: …

### Problems
1. <file:line> <problem> → <fix>

Verdict: APPROVE / REQUEST CHANGES
```

Keep it short. Report CI as it is; don't run the tests or change any code.
