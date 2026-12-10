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
| Opens a GitHub pull request from the task branch | ✅ | ✅ | ✅ | ◐ (via gh by request) | — | ✅ **PR aç** on the task board | Done (0.1.3) |
| Starts work from a GitHub issue | ✅ | ✅ (resolver) | ✅ (Linear/GitHub) | ❌ | — | ✅ issue link or `owner/repo#N` in the command; the PR closes it | Done (0.1.5) |
| Runs project tests after merge | ✅ | ✅ | ✅ | ◐ | — | ✅ npm, pytest, Cargo, Go, .NET, Gradle, Maven | Done (0.1.2) |
| Runs project tests on the task branch before merge | ✅ | ✅ | ✅ | ◐ | — | ✅ automatic in the worktree; merge asks when they fail; result in the PR | Done (0.1.10) |
| Repository instructions file (AGENTS.md, microagents, rules) | ✅ knowledge | ✅ microagents | ✅ rules | ✅ CLAUDE.md | — | ✅ every CLI specialist and the reviewer get the files their engine does not read itself | Done (0.1.4) |
| Resume interrupted work after restart | ✅ | ✅ | ✅ (cloud) | ◐ (--resume) | — | ✅ one click; continues on the task's own branch | Done (0.1.6) |
| Cost / token accounting | ✅ ACUs | ✅ per conversation cost | ✅ | ◐ /cost | ❌ | ✅ tokens per task, daily and per-project totals; dollars only where the engine reports them (Claude) | Done (0.1.7) |
| Daily spending limit | ✅ (ACU limits) | ◐ (per-conversation budget) | ✅ (usage limits) | ❌ | ❌ | ✅ dollars and/or tokens per day; new work stops at the limit | Done (0.1.11) |
| Usage-limit guard and automatic engine fallback | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | — |
| Scheduled commands (time or "when limits reopen") | ◐ | ❌ | ❌ | ◐ (cloud schedules) | ❌ | ✅ | — |
| Permission requests approved from the UI | ✅ | ✅ | ◐ | ✅ (terminal) | ❌ | ✅ (bridge sessions) | — |
| Phone / remote control | ✅ (Slack, web) | ✅ (web) | ✅ (web, Slack, mobile) | ✅ (Remote Control) | ❌ | ✅ bridge | — |
| Desktop notifications and speech | ◐ | ❌ | ◐ | ◐ hooks | ❌ | ✅ | — |
| Live pixel-art office showing agent state | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | — |
| Editable office layout | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ pin agents to desks, place decorations | Done (0.1.9) |
| Shows external CLI sessions as characters | — | — | — | — | ✅ (transcripts) | ✅ (bridge) | — |
| Reports: success rate, rounds, duration per specialist | ◐ | ❌ | ◐ | ❌ | ❌ | ✅ | — |
| Self-updating installer | ✅ (SaaS) | ✅ (Docker/SaaS) | ✅ | ✅ | ✅ (Marketplace) | ✅ MSI + in-app updater (0.1.1) | — |
| Browser / desktop computer use for agents | ✅ | ✅ | ✅ | ◐ (MCP) | — | ◐ through CLI MCP config | — |
| Runs fully in the cloud | ✅ | ✅ | ✅ | ✅ (web) | ❌ | ❌ local Windows app | Out of scope |

## Gap list, in the order they are being implemented

1. ✅ 0.1.2 — **Post-merge tests beyond npm** — detect pytest, Cargo, Go, .NET and Gradle/Maven projects.
2. ✅ 0.1.3 — **Open a GitHub pull request** from a task branch with `gh`, as an alternative to local merge.
3. ✅ 0.1.4 — **Repository instructions** — share `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursorrules` and Copilot instructions across engines.
4. ✅ 0.1.5 — **Task from a GitHub issue** — paste an issue URL or `owner/repo#N` into the command box.
5. ✅ 0.1.6 — **Resume interrupted tasks** — offer to re-queue tasks that were active when Ofis closed.
6. ✅ 0.1.7 — **Cost totals** per day and per project in Reports, from the per-task usage already recorded.

Sources: [Pixel Agents](https://github.com/pablodelucca/pixel-agents),
[Cursor cloud agents release notes](https://cursor.com/docs/release-notes/cloud-agents.md),
[OpenHands metrics guide](https://docs.openhands.dev/sdk/guides/metrics),
[Claude Code documentation](https://docs.claude.com/en/docs/claude-code).
