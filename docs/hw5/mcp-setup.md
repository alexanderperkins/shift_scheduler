# MCP Integration: GitHub MCP

## What it is and why I chose it

The [GitHub MCP server](https://github.com/github/github-mcp-server) lets Claude Code read and write GitHub directly: list and open pull requests, read diffs, post comments, and create issues (44 tools in my setup).

My `/review` skill (Part 1) produces a review report, but before this integration that report only lived in my terminal. With GitHub MCP, one Claude Code session can open the PR, post the review on it, and turn serious findings into tracked issues, so the review becomes visible to my team. The instructor asked for an MCP server different from the one our P3 team shares, so I chose GitHub instead of Playwright.

## Prerequisites

- Claude Code v2.1.337 on Windows
- A GitHub **classic** personal access token with only the `repo` scope, 30-day expiry. The repository belongs to another account (I am a collaborator), and fine-grained tokens cannot reach personal repositories owned by someone else.
- The token stored in a **user environment variable** `GITHUB_PAT`, never in the repo.

## Setup (how to reproduce)

1. Create the token: GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token (classic). Note `claude-code-hw5`, expiry 30 days, scope `repo`.
2. Store it (PowerShell), then open a new terminal:

   ```powershell
   [Environment]::SetEnvironmentVariable("GITHUB_PAT", "<your token>", "User")
   ```

3. Add the server at project scope from the repo root. The single quotes keep `${GITHUB_PAT}` literal, so Claude Code expands it at connect time and the token never lands in `.mcp.json`:

   ```powershell
   claude.cmd mcp add --transport http github https://api.githubcopilot.com/mcp/ -H 'Authorization: Bearer ${GITHUB_PAT}' --scope project
   ```

   On Windows PowerShell, plain `claude` failed because script execution is disabled (`claude.ps1 cannot be loaded`). Calling `claude.cmd` avoids that without changing the execution policy.

4. Resulting `.mcp.json` (committed, contains no secret):

   ```json
   {
     "mcpServers": {
       "github": {
         "type": "http",
         "url": "https://api.githubcopilot.com/mcp/",
         "headers": {
           "Authorization": "Bearer ${GITHUB_PAT}"
         }
       }
     }
   }
   ```

5. Start `claude.cmd` in the repo and approve the project MCP server when asked. Before approval, `claude mcp list` shows `github ... Pending approval`.

## Verify

| Step | Result | Evidence |
|---|---|---|
| `claude mcp list` | `github: https://api.githubcopilot.com/mcp/ (HTTP) - √ Connected` | `session-logs/hw5-09-mcp-list.png` |
| `/mcp` in Claude Code | Project MCPs → `github` √, 44 tools | `session-logs/hw5-10-mcp-tools.png` |
| Smoke test: "use github mcp, list newest 5 pr from alexanderperkins/shift_scheduler" | Listed PR #2 and #1 (both merged), noted the current branch has no PR | `session-logs/hw5-10b-mcp-smoke-test.png` |

## Demonstrated workflow: PR → review → issue, without leaving Claude Code

| # | What I did | Result | Evidence |
|---|---|---|---|
| 1 | `git push -u origin hw5/review-skill-mcp` | Branch on GitHub (not merged into main) | |
| 2 | Prompt: "Use the GitHub MCP to open a draft pull request … from branch hw5/review-skill-mcp into main … check that there is no open PR for the same branch …" | Draft [PR #3](https://github.com/alexanderperkins/shift_scheduler/pull/3) with a per-commit description; checked no duplicate PR and no secret in `.mcp.json` | `session-logs/hw5-11-mcp-create-pr.png` |
| 3 | `/clear`, then `/review main..HEAD --post 3` | The v2 skill ran in a forked agent (53s), ran `npm test` (63 passed), `tsc` and `lint`, and posted the full report as a [PR comment](https://github.com/alexanderperkins/shift_scheduler/pull/3#issuecomment-7446631142): 1 Major (no red commit before `conflictsByShift`), 2 Minor. Verdict APPROVE WITH NITS | `session-logs/hw5-12-review-post-to-pr.png`, `session-logs/hw5-15-github-pr3-review.png` |
| 4 | Prompt: "Use the GitHub MCP to open one issue for each Blocker and Major finding … Start each title with [review] … add a comment on the PR listing links to those issues …" | Searched for duplicates, opened [Issue #4](https://github.com/alexanderperkins/shift_scheduler/issues/4) "[review] No failing-test commit before conflictsByShift (TDD evidence missing)" with file:line, problem, fix and links back; commented on PR #3 linking it | `session-logs/hw5-13-mcp-issues.png`, `session-logs/hw5-14-github-issue4.png` |

Transcript of steps 3 and 4: `session-logs/hw5-12-mcp-review-post-and-issue.txt`.

The PR stays a draft and will not be merged: HW5 lives only on the `hw5/review-skill-mcp` branch.

## How it connects to the skill

`/review` v2 has an optional `--post <PR number>` argument. Step 4 of the skill posts the finished report as a single PR comment through the GitHub MCP and nothing else (no approve, merge, labels or issues). Turning findings into issues is a separate, explicit prompt, so the skill itself stays almost read-only.

## What it enables

- Review results reach the team where they already work (the PR), instead of staying in my terminal.
- Serious findings become tracked issues with exact file:line and a link back to the review, in one step.
- Claude can check GitHub state before acting (existing PRs, duplicate issues), which I previously did by hand in the browser.

## Limitations and risks

- Writes go to a shared team repository, so I used a draft PR and `[review]`-prefixed issues, and the skill posts only one comment.
- A classic `repo` token is broad. I limited the expiry to 30 days and kept it in an environment variable, and `.mcp.json` only references it.
- Each GitHub write asks for permission the first time; tool names can differ between server versions.
- The review checks ran on the branch tip, not on each reviewed commit (noted as a v3 improvement in `skill-iteration.md`).

# Playwright MCP setup

## What it enables

The Playwright MCP server lets Claude Code drive a real browser: open pages, click links, resize the window, read console errors, and take screenshots. Before this, Claude could only read code and run Vitest, which renders pages to HTML in Node. It could not see what a user actually sees: local time conversion, layout at phone width, contrast, or console errors.

## Prerequisites

- Node.js and npm (the server runs through `npx`, so nothing is added to `package.json`)
- Claude Code
- A Chromium-based browser. The server looks for Google Chrome by default. On this machine Chrome is not installed, so the config uses Microsoft Edge, which ships with Windows.

## Setup

1. Add the server at project scope, so the config is saved in `.mcp.json` and shared through the repo.

   Windows (`cmd /c` is required for `npx` to launch on native Windows):

        claude mcp add playwright --scope project -- cmd /c npx -y @playwright/mcp@latest --browser msedge

   macOS or Linux, with Chrome installed:

        claude mcp add playwright --scope project -- npx -y @playwright/mcp@latest

2. Check the config: `Get-Content .mcp.json` should show a `playwright` entry.
3. Run `claude mcp list`. A new project server shows "Pending approval". This is expected: Claude Code asks before running servers defined by a repo.
4. Start the app in a second terminal with `npm run dev` (http://localhost:3000).
5. Run `claude` and choose "Use this MCP server" when asked. Choosing this one, instead of "all future MCP servers", means any server added to `.mcp.json` later still needs approval.
6. Type `/mcp`. `playwright` should show as connected, with 25 tools.

## Troubleshooting

| Problem | Fix |
|---|---|
| The browser fails to launch because Chrome is not found | Add `"--browser", "msedge"` to the args in `.mcp.json`, or install Chrome with `npx playwright install chrome`. Then reconnect. |
| A config change has no effect | In Claude Code, run `/mcp`, select `playwright`, and choose Reconnect, or restart Claude Code. |
| A `.playwright-mcp/` folder appears | It holds the server's snapshots and logs. It is listed in `.gitignore`. |
| Claude asks to approve each browser action | Approve Playwright tools for the session when prompted. |

## Demo

Task: QA the `/shifts` page in a real browser, without changing app code.

- Prompt and full session: `session-logs/mcp-demo-session.txt`
- Findings: `mcp-demo-findings.md`
- Screenshots: `session-logs/mcp-01-setup.png` (config), `mcp-02-connected.png` (server connected), `mcp-03-browser.png` (Edge under Claude's control), `mcp-04-browser-view.png` (taken by Playwright at 375px), `mcp-05-report.png` (summary)

Result: all 5 rows match the seed data and staffing rules, times convert correctly to local time, and there are no console errors. The run found 5 usability issues that unit tests could not catch, led by a Time column squeezed to about 51px at phone width.
