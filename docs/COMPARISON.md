# Feyzullah Ofis vs. similar tools

Feature comparison against the products Feyzullah Ofis resembles: autonomous coding agents
(Devin, OpenHands, Cursor background/cloud agents), Claude Code's own subagents and agent teams,
and pixel-art agent visualisers (Pixel Agents for VS Code and its forks). Columns describe what each
product publicly documents as of December 2026; the Ofis column is checked against this repository's
code. ✅ = present, ◐ = partial, ❌ = missing, — = not applicable.

"Planned" in the last column marks the gaps this repository is closing, most valuable first; the
release that closed each one is noted once it ships.

| Feature | Devin | OpenHands | Cursor background agents | Claude Code subagents / teams | Pixel Agents (VS Code) | Feyzullah Ofis | Status |
|---|---|---|---|---|---|---|---|
| Several agents working in parallel | ✅ | ◐ (one per conversation) | ✅ (up to ~8) | ✅ | — (visualises only) | ✅ per working directory lanes | — |
| Planner / manager that splits work and hires specialists | ✅ | ◐ | ◐ (/multitask) | ✅ lead agent | — | ✅ Prompt Master + Manager + catalogs | — |
| Independent reviewer agent with correction loop | ◐ | ❌ | ◐ (Bugbot, separate) | ◐ | — | ✅ Reality Checker | — |
| Mixes engines (Claude, Codex, Antigravity, API models) | ❌ | ✅ (any LLM) | ◐ (model picker) | ❌ (Claude only) | ❌ (Claude transcripts) | ✅ | — |
| Isolated branch per task | ✅ (VM) | ✅ (sandbox) | ✅ (cloud VM + branch) | ◐ (worktrees by hand) | — | ✅ git worktrees | — |
| Diff review, merge, discard, revert in the app | ✅ | ◐ | ✅ | ❌ | — | ✅ | — |
| Opens a GitHub pull request from the task branch | ✅ | ✅ | ✅ | ◐ (via gh by request) | — | ❌ | Planned (2) |
| Starts work from a GitHub issue | ✅ | ✅ (resolver) | ✅ (Linear/GitHub) | ❌ | — | ❌ | Planned (4) |
| Runs project tests after merge | ✅ | ✅ | ✅ | ◐ | — | ◐ npm only | Planned (1) |
| Repository instructions file (AGENTS.md, microagents, rules) | ✅ knowledge | ✅ microagents | ✅ rules | ✅ CLAUDE.md | — | ◐ CLIs read their own; API agents and reviewer do not | Planned (3) |
| Resume interrupted work after restart | ✅ | ✅ | ✅ (cloud) | ◐ (--resume) | — | ❌ marked failed | Planned (5) |
| Cost / token accounting | ✅ ACUs | ✅ per conversation cost | ✅ | ◐ /cost | ❌ | ◐ tokens and quota, no per-task cost | Planned (6) |
| Usage-limit guard and automatic engine fallback | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | — |
| Scheduled commands (time or "when limits reopen") | ◐ | ❌ | ❌ | ◐ (cloud schedules) | ❌ | ✅ | — |
| Permission requests approved from the UI | ✅ | ✅ | ◐ | ✅ (terminal) | ❌ | ✅ (bridge sessions) | — |
| Phone / remote control | ✅ (Slack, web) | ✅ (web) | ✅ (web, Slack, mobile) | ✅ (Remote Control) | ❌ | ✅ bridge | — |
| Desktop notifications and speech | ◐ | ❌ | ◐ | ◐ hooks | ❌ | ✅ | — |
| Live pixel-art office showing agent state | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | — |
| Editable office layout | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | Later |
| Shows external CLI sessions as characters | — | — | — | — | ✅ (transcripts) | ✅ (bridge) | — |
| Reports: success rate, rounds, duration per specialist | ◐ | ❌ | ◐ | ❌ | ❌ | ✅ | — |
| Self-updating installer | ✅ (SaaS) | ✅ (Docker/SaaS) | ✅ | ✅ | ✅ (Marketplace) | ✅ MSI + in-app updater (0.1.1) | — |
| Browser / desktop computer use for agents | ✅ | ✅ | ✅ | ◐ (MCP) | — | ◐ through CLI MCP config | — |
| Runs fully in the cloud | ✅ | ✅ | ✅ | ✅ (web) | ❌ | ❌ local Windows app | Out of scope |

## Gap list, in the order they are being implemented

1. **Post-merge tests beyond npm** — detect pytest, Cargo, Go, .NET and Gradle/Maven projects.
2. **Open a GitHub pull request** from a task branch with `gh`, as an alternative to local merge.
3. **Repository instructions** — read `AGENTS.md` / `CLAUDE.md` from the target repo into the reviewer and API-agent prompts.
4. **Task from a GitHub issue** — paste an issue URL or `owner/repo#N` into the command box.
5. **Resume interrupted tasks** — offer to re-queue tasks that were active when Ofis closed.
6. **Per-task cost estimate** from reported token usage.

Sources: [Pixel Agents](https://github.com/pablodelucca/pixel-agents),
[Cursor cloud agents release notes](https://cursor.com/docs/release-notes/cloud-agents.md),
[OpenHands metrics guide](https://docs.openhands.dev/sdk/guides/metrics),
[Claude Code documentation](https://docs.claude.com/en/docs/claude-code).
