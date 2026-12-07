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