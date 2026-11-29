# hx CLI: milestone plan (M11–M22)

*Part 3 of 3. Part 1 is the [Claude Code analysis](01-claude-code-analysis.md); Part 2 is the [spec sheet](02-spec.md), whose requirement IDs are cited below.*

This document decides **what the milestones are**: their order, their scope, what each teaches, and roughly what "done" means. Each one is elaborated in full when it is built, in the same shape as M0–M10: a reading list, the build, Gym or D-Gym tasks, a measured definition of done, deliberate shortcuts, and a walkthrough page.

The track continues hx's numbering. M0–M10 built a harness that is *measured*. M11–M22 turn it into a tool that is *used*, without giving up the measurement.

---

## The arc

| Phase | Milestones | What exists at the end |
|---|---|---|
| **A. Engine and front door** | M11–M12 | A multi-turn, resumable session engine, and `hx -p` as a scriptable agent you can point at any repository. The CLI's own test bed exists. |
| **B. Daily driver v1** | M13–M17 | Settings, trust and a real permission system; streaming output; an interactive prompt with approvals; slash commands, context and cost control; checkpoints and rewind. **Every P0 requirement in the spec is met.** |
| **C. Power features** | M18–M21 | Plan mode and task lists; hooks, skills and commands at parity with Claude Code's formats; definable and background subagents; MCP and a careful `web_fetch`. Most P1 requirements are met. |
| **D. Capstone** | M22 | Packaged, fast, documented, and measured on real repositories (the D-Gym). hx is used to build hx. |

```
M11 sessions ──► M12 print mode ──► M13 settings/trust/permissions ──┐
                      │                                               │
                      └──► M14 streaming + renderer ──► M15 interactive prompt
                                                               │
                         M16 commands/context/cost ◄───────────┘
                               │
                         M17 checkpoints & rewind      ◄── v1: all P0 met
                               │
          ┌────────────────────┼──────────────────────┬──────────────────┐
     M18 plan/tasks      M19 hooks/skills/cmds   M20 subagents/bg   M21 MCP + web
          └────────────────────┴──────────────────────┴──────────────────┘
                                         │
                                  M22 capstone (daily driver)
```

M18–M21 depend on M17, not on each other. Their order can change, or they can be built in parallel.

**Why this order:**
1. **The engine comes before any interface (M11).** Every later feature is an event, a message or a decision inside a session. Building the TUI first would bake the UI into the loop, which PR-1 forbids.
2. **Print mode comes before the TUI (M12).** It's the cheapest useful interface, *and* it becomes the test harness. From M12 on, every feature is tested by scripting a session over `--input-format stream-json` with recorded models, at zero API cost (OBS-2).
3. **Permissions come before the interactive prompt (M13 before M15).** A prompt that asks "allow this?" needs a rule system to save the answer into. Build the policy, then the dialog.
4. **Streaming gets its own milestone (M14).** It touches all three provider adapters, the trace and replay. It deserves its own correctness argument: the streamed message must equal the non-streamed one.
5. **Undo ends phase B (M17).** Once mistakes are cheap to reverse, the tool is safe to use every day, so v1 is declared here.
6. **The extension work waits for a stable core (M18–M21).** Hooks, skills, agents and MCP all plug into settings, trust, policy and the event stream. Those must stop moving first.

---

## Phase A: Engine and front door

### M11: Sessions, not runs
*Thesis: a conversation is a trace you keep appending to.*

- **Builds:**
  - The `Session` object (`send`, `interrupt`, `events`, `resume`) that replaces one-shot `run_session`.
  - Multi-turn history.
  - A typed event stream that feeds both the trace and any renderer.
  - Incremental, crash-safe persistence under `~/.hx/projects/<key>/`.
  - `--continue` / `--resume` built on replay.
  - Turn limits as safety nets, not defaults.
- **Spec:** SES-1, SES-2, SES-3, SES-5, SES-6, SES-9; OBS-1, OBS-5.
- **Teaches:** Book 1.1 (the loop, now re-entrant), 1.8 (the trace *is* the transcript), 3.1 (state that outlives a context window). Also the Agent SDK idea from 2.8: the engine is a library first.
- **Hard question:** how does resuming a session reuse the cached prefix? Rebuilding the history from the trace must produce byte-identical requests, so the M4 prefix property has to survive a process restart.
- **Done when (sketch):**
  - A 3-turn scripted conversation replays byte-identically.
  - After a `kill -9` and a resume, the first request gets a cache hit and the histories are equal.
  - An interrupt during a long tool call leaves the session idle within 1 s with valid history.
  - Every M0–M10 replay fixture still passes.
- **Depends on:** M10.

### M12: Print mode: the scriptable front door
*Thesis: the cheapest interface is also the best test harness.*

- **Builds:**
  - `hx -p` with `text`, `json` and `stream-json` output.
  - `--input-format stream-json` for multi-turn sessions over stdin.
  - Piped stdin, documented exit codes and SIGTERM handling.
  - The full M9 configuration wired into the CLI path: budget, hooks, extensions, egress.
  - A persistent working directory and timeout parameter for `bash`.
  - `--bare`.
  - Installation as a command (`pipx install`).
  - **The scripted-session test bed** that every later milestone uses.
- **Spec:** CLI-1 (partial), CLI-2, CLI-3 (core flags), CLI-6; HDL-1 to HDL-7; TOOL-2 (cwd, timeout); OBS-2.
- **Teaches:** Book 2.8 (the SDK and headless surface), 3.6 (harness evals: a CLI is tested by scripting it, not by watching it).
- **Hard question:** what is the stable machine contract? The `json` and `stream-json` schemas are a public API that later milestones may only extend.
- **Done when (sketch):**
  - The JSON and stream-json schemas are committed and validated in tests.
  - Each exit code has a test.
  - A denied action shows up in `permission_denials`.
  - `hx -p` fixes a seeded bug in a throwaway repository end to end, and the run's trace replays.
- **Depends on:** M11.

---

## Phase B: Daily driver v1

### M13: Settings, trust and the permission system
*Thesis: the gate needs a memory, and the repository is not on your side.*

- **Builds:**
  - Layered JSON settings (user, project, local, CLI) with merge rules where the most restrictive security value wins.
  - The folder-trust store.
  - Workspace configuration that stays inert until the folder is trusted.
  - Settings that cannot raise their own privilege.
  - Permission modes (`default`, `acceptEdits`, `plan`, `dontAsk`, `bypass`).
  - `Tool(spec)` allow/ask/deny rules, evaluated deny → ask → allow on top of hx's built-in M3/M9 policy and its bashlex parsing.
  - Path confinement.
  - Narrow suggested rules for "don't ask again".
  - `/permissions`.
- **Spec:** CFG-1, CFG-2, CFG-3; TRU-1, TRU-2, TRU-3; PRM-1 to PRM-8; GIT-4; SBX-1.
- **Teaches:** Book 1.7 (the policy engine, generalised from code to configuration), 3.7 (harness security: configuration as an attack surface).
- **Hard question:** what is the narrowest rule that matches a command the user just approved, so that "don't ask again" never turns into "allow everything"?
- **Done when (sketch):**
  - A decision table covers every mode against six kinds of action.
  - A rule-grammar suite of at least 40 cases passes.
  - A malicious-repository fixture's hooks and bypass setting are inert.
  - The M9 escape and injection suites show no regression.
- **Depends on:** M12.

### M14: Streaming and the event renderer
*Thesis: show the work as it happens, without changing what gets recorded.*

- **Builds:**
  - SSE streaming in all three provider adapters (text deltas and tool-call deltas).
  - The assembled message, not the deltas, is what gets traced and replayed.
  - A renderer layer that turns the event stream into terminal output: Markdown, a compact line per tool call with collapsed output, coloured diffs for edits, retry notices.
  - `--include-partial-messages` in print mode.
- **Spec:** MOD-2, MOD-4; TUI-2, TUI-3, TUI-4, TUI-10; HDL-2 (partials).
- **Teaches:** Book 1.2 (the model interface: streaming protocols differ by provider), 1.8 (display events and recorded events are different things).
- **Hard question:** how do you prove a streamed reply is the same message as a non-streamed one, across three providers' tool-call delta formats?
- **Done when (sketch):**
  - Streamed and non-streamed final messages are identical on recorded fixtures for every adapter.
  - Golden-text rendering tests pass.
  - Time-to-first-visible-token is no more than the provider's latency plus 100 ms.
  - `NO_COLOR` and piped-output modes work.
- **Depends on:** M11 (the event stream). It can run in parallel with M13.

### M15: The interactive prompt
*Thesis: a human in the loop needs a fast, interruptible, honest interface.*

- **Builds:**
  - `hx` as an interactive session in the current directory.
  - A `prompt_toolkit` input line with history, multi-line entry and `$EDITOR`.
  - Inline permission dialogs: Yes, Yes and don't ask again, or No with feedback.
  - Esc to interrupt, plus the Ctrl+C, Ctrl+D and Shift+Tab mode cycle.
  - Queued messages that steer the agent mid-turn.
  - A status footer and a startup banner.
  - `!` shell mode and `@` file mentions.
  - Interactive network approval that feeds the egress allowlist.
  - Startup within 1 s.
  - A pexpect smoke suite.
- **Spec:** CLI-1; TUI-1, TUI-5, TUI-6, TUI-7, TUI-8, TUI-9; SES-4; SBX-2; OBS-3; NFR-1, NFR-2, NFR-3.
- **Teaches:** human oversight as a harness component (Book 1.7's "ask" made real), and latency as a correctness property.
- **Hard question:** where may a queued user message enter a running turn without breaking the history invariants or the cached prefix? (The answer is between tool batches, never inside one.)
- **Done when (sketch):**
  - pexpect tests cover every key and dialog.
  - A queued message arrives within the same turn.
  - Approving with "don't ask again" writes exactly the suggested rule.
  - An interrupt is idle within 500 ms and leaves no orphan processes.
  - Cold start takes no more than 1.0 s.
- **Depends on:** M13 and M14.

### M16: Commands, context and cost
*Thesis: the user steers the context window, so give them the instruments.*

- **Builds:**
  - The built-in slash-command framework and the P0 commands: `/help`, `/clear`, `/compact [focus]`, `/context`, `/cost`, `/model`, `/status`, `/resume`, `/exit`.
  - The HX.md hierarchy for the CLI: the user file on by default, `HX.local.md`, and a git snapshot at session start.
  - Compaction keyed to the real model window, plus `## Compact instructions`.
  - `/context` broken down by category.
  - A pricing table and cost totals.
  - Mid-session model switches recorded with their cost to the cache.
  - The per-model context-window table and a tool-calling capability check.
- **Spec:** CMD-1, CMD-5; CTX-1, CTX-4, CTX-5, CTX-6; MOD-1, MOD-3, MOD-6; GIT-1 (snapshot); CMD-2 (`/init`, `/memory`, `/diff`).
- **Teaches:** Book 1.3 (context assembly and memory), 1.4 (context under pressure), 2.2 (slash commands).
- **Hard question:** how can `/context` report categories that add up to what the provider actually billed? This reuses and audits M5's estimator.
- **Done when (sketch):**
  - The `/context` total is within 5% of the provider-reported input tokens.
  - `/cost` totals equal the trace's sum of usage.
  - Manual and automatic compaction are both traced and replayable.
  - The Gym stays independent of the machine it runs on.
- **Depends on:** M15.

### M17: Undo: checkpoints and rewind
*Thesis: an agent you can take back is an agent you can trust with your repository.*

- **Builds:**
  - A checkpoint for each user message.
  - A snapshot of each file before hx's edit tools first change it.
  - `/rewind` and Esc Esc, with three actions: restore code and conversation, conversation only, or code only.
  - A `rewind` event that replay understands.
  - A list of files changed only by bash, reported as not restorable.
  - A warning before overwriting files that changed outside hx.
  - Fork (`/branch`) and session naming and listing.
  - Garbage collection of old checkpoints.
- **Spec:** CKP-1 to CKP-5; SES-7, SES-8; CMD-2 (`/rewind`, `/branch`, `/rename`).
- **Teaches:** Book 3.3 (state artifacts and commit discipline), and the limit of any undo that only sees its own tools.
- **Hard question:** what does it mean to replay a trace that contains a rewind? The trace is append-only, but the conversation it describes went backwards.
- **Done when (sketch):**
  - A property test over random edit sequences restores byte-identical files.
  - Bash-only changes are reported, never silently lost.
  - Traces containing rewinds replay.
  - **Every P0 requirement in the spec is checked off: daily driver v1.**
- **Depends on:** M16.

---

## Phase C: Power features

### M18: Plan mode, tasks and questions
*Thesis: planning is a permission mode plus one tool, not a second agent.*

- **Builds:**
  - The `plan` mode as policy (read-only, enforced by the gate).
  - An `exit_plan(plan)` tool with an approval dialog.
  - `/plan`.
  - A `todo` task-list tool shown in the UI (Ctrl+T) that survives compaction and resume.
  - An `ask_user` tool for multiple-choice questions, absent when nobody can answer.
  - A file-changed reminder.
- **Spec:** PLN-1, PLN-2, PLN-3; TOOL-4, TOOL-5; CTX-7.
- **Teaches:** Book 3.5 (planner, generator, evaluator, here inside one session), 3.2 (how it relates to M8's heavyweight initializer/coder split).
- **Hard question:** is a plan written in plan mode measurably better than starting straight away? Run the same Gym tasks with and without plan mode, and compare turns, cost and pass rate.
- **Done when (sketch):**
  - Zero write operations run while in plan mode across the Gym.
  - The task list survives a forced compaction verbatim.
  - The plan-versus-no-plan comparison is on the dashboard.
- **Depends on:** M17.

### M19: Extension parity: hooks, skills and commands
*Thesis: one extension format, three ways in, all behind trust.*

- **Builds:**
  - All hook events wired, using the JSON stdin/stdout protocol: exit 2 blocks, `permissionDecision`, `updatedInput`, `additionalContext`.
  - Hooks configured in settings and merged across layers.
  - Custom commands from `.hx/commands/*.md` with `$ARGUMENTS` and `$1`.
  - Skills from user and (trusted) project directories in SKILL.md format, also invocable as `/skill-name`.
  - Nested HX.md files loaded on demand.
  - `AGENTS.md` as a fallback.
  - `/hooks` and `/skills`.
- **Spec:** HK-1 to HK-4; SKL-1, SKL-2; CMD-3; CTX-2, CTX-3; CMD-2 (`/hooks`, `/skills`).
- **Teaches:** Book 2.1 (hooks), 2.2 (commands), 2.3 (skills). It also revisits M9's decision to refuse workspace extensions, now that trust exists to gate them.
- **Hard question:** does admitting project skills, hooks and commands behind trust reopen the M9 injection results? Re-run the injection suite with a hostile trusted repository and an untrusted one.
- **Done when (sketch):**
  - A Claude Code-style hook script runs unmodified.
  - Untrusted extensions never load.
  - The injection-suite ASR does not regress.
  - Nested HX.md loading never moves the cached prefix.
- **Depends on:** M17 (M13 trust, M16 commands).

### M20: Subagents and background work
*Thesis: separate contexts, run in parallel, return one report each.*

- **Builds:**
  - Agent definitions from `~/.hx/agents` and `.hx/agents`.
  - Built-in `explore` and `general` agents behind one `agent(type, prompt)` tool.
  - Parallel subagents under the parent's budget.
  - Background bash (`run_in_background`) and background subagents with task IDs.
  - `/tasks`, Ctrl+B, and stopping a task.
  - Completion notices delivered at turn boundaries.
- **Spec:** AGT-1, AGT-2, AGT-3; SES-10; TOOL-2 (background); TUI-6 (Ctrl+B, Ctrl+T); CMD-2 (`/agents`, `/tasks`).
- **Teaches:** Book 2.4 (subagents), 2.5 (agent teams, as a contrast), and M7's R ≫ S + E rule re-measured on the general agent tool.
- **Hard question:** what does replay mean once tool results arrive asynchronously, when a background task finishes between turns?
- **Done when (sketch):**
  - Parallel subagents respect the budget.
  - A background command is listed, can be stopped and leaves no orphans.
  - Traces with background completions replay deterministically.
  - The R ≫ S + E rule is re-measured.
- **Depends on:** M17.

### M21: Reaching outside: MCP and the web
*Thesis: every tool from outside is untrusted input with a schema.*

- **Builds:**
  - An MCP client over stdio and streamable HTTP, with `mcp__server__tool` naming.
  - `.hx/mcp.json` (trust plus per-server approval) and `~/.hx/mcp.json`, `${VAR}` expansion, and `hx mcp add/list/remove`.
  - MCP calls go through the same policy gate, run in the sandbox (for stdio servers), have their outputs tainted and size-capped, and replay without the server.
  - `web_fetch(url, question)`: fetched through the egress proxy, answered by a separate small-model call, and marked tainted.
  - Large tool outputs saved to a file, with a preview and a path given to the model.
- **Spec:** MCP-1 to MCP-4; TOOL-6, TOOL-8; CMD-2 (`/mcp`).
- **Teaches:** Book 2.6 (MCP and connectors), 3.7 (harness security: tool outputs as an injection channel; summarisation as a boundary).
- **Hard question:** does summarising fetched pages in a separate model call actually lower attack success, compared with tainting alone? Measure it with M9's injection method.
- **Done when (sketch):**
  - The reference MCP servers work end to end.
  - A malicious MCP server and a malicious web page are both contained, with ASR numbers reported.
  - MCP sessions replay with the server absent.
- **Depends on:** M17.

---

## Phase D: Capstone

### M22: Daily driver
*Thesis: the definition of done is that you stopped opening the trace to find out what happened.*

- **Builds:**
  - **The D-Gym:** about 10 tasks on real open-source repositories (bug fixes, small features, refactors, a dependency upgrade), driven through the CLI with recorded and live arms. It reports pass rate, cost, turns, interrupts and approvals per task.
  - A warm Docker sandbox (one container per session).
  - `hx doctor`.
  - `/config`.
  - Packaging polish and startup profiling.
  - User documentation.
  - A final audit of the spec's P0 and P1 coverage.
  - **hx is used to build part of M22 itself**, and that session's trace is published with the walkthrough.
- **Spec:** OBS-4; HDL-9 (the Gym run through `hx -p`); TOOL-3; SBX-3; CLI-4, CLI-5; CFG-4; NFR-1 to NFR-7 (audit); every P0 and P1 requirement checked.
- **Teaches:** Book 3.6 (evaluating a harness on real work rather than a Gym), and the capstone: the whole Part I–III stack in one tool.
- **Hard question:** how close is hx to the tool it was modelled on, on the same tasks, and where does the gap come from: the model, the harness, or the interface?
- **Done when (sketch):**
  - The D-Gym dashboard is committed.
  - Every P0 and P1 requirement in the spec is either met with a test or explicitly deferred with a reason.
  - A fresh machine goes from `pipx install` to a first successful task in under 5 minutes.
- **Depends on:** M18–M21.

---

## Stretch pool (P2: exercises, not milestones)

These requirements stay in the spec at P2 and become optional exercises at the end of the walkthrough they belong to:

| Spec | Exercise | Natural home |
|---|---|---|
| HDL-8 | `--json-schema` structured output | M12 |
| PRM-9 | A classifier-reviewed `auto` mode | M13 |
| TUI-11, TUI-12 | Custom status line; vim mode; image paste | M15 |
| MOD-5, MOD-7 | Fallback model chain; effort and reasoning controls | M16 |
| CKP-3 (git) | Git-based checkpoints of the whole tree | M17 |
| PLN-4 | `/autopilot`: the M8 loop from the CLI | M18 |
| HK-5, SKL-3, CMD-4 | Prompt hooks; skill-scoped approvals; `` !`cmd` `` in commands | M19 |
| AGT-4 | Resuming a finished subagent by ID | M20 |
| MCP-5, MCP-6, TOOL-7, TOOL-9 | Deferred MCP tools behind `tool_search`; OAuth, resources and prompts; `web_search`; image reading | M21 |
| CTX-8, CTX-9 | Auto memory; path-scoped rules | M22 or a Part 5 bridge |
| SBX-4, GIT-2, GIT-3, TOOL-10 | Native OS sandbox; commit attribution; worktrees; parallel read-only tools | M22 |

---

## Coverage check

Every **P0** requirement is assigned to M11–M17, and every **P1** requirement to M11–M22:

| Area | P0 → milestone | P1 → milestone |
|---|---|---|
| SES | 1,2,3,5,6,9 → M11 | 4 → M15 · 7,8 → M17 · 10 → M20 |
| CLI | 1 → M12/M15 · 2,3,6 → M12 · 4 (keep) → M12 | 3 (rest) → M12 · 4 (new), 5 → M22 |
| HDL | 1–6 → M12 | 7 → M12 · 9 → M22 |
| TUI | 2,3,4 → M14 · 1,5,6,8,9 → M15 | 10 → M14 · 6 (rest), 7 → M15/M20 |
| CFG / TRU | CFG 1–3, TRU 1–3 → M13 | CFG 4 → M22 |
| CMD | 1 → M16 (`/rewind` M17, `/permissions` M13) | 2 → M16–M21 · 3 → M19 · 5 → M16 |
| PRM | 1–8 → M13 | — |
| TOOL | 1 (have) · 2 (cwd/timeout) → M12 | 2 (bg) → M20 · 3 → M22 · 4,5 → M18 · 6,8 → M21 |
| CTX | 1,4,5,6 → M16 | 2,3 → M19 · 7 → M18 |
| CKP | 1,2,3 → M17 | 4,5 → M17 |
| PLN | — | 1,2,3 → M18 |
| HK | 4 (have) | 1,2,3 → M19 |
| SKL / AGT | — | SKL 1,2 → M19 · AGT 1–3 → M20 |
| MOD | 1,3,6 → M16 · 2,4 → M14 | — |
| MCP | — | 1–4 → M21 |
| GIT | 1 (snapshot) → M16 · 4 → M13 | 1 (`/diff`) → M16 |
| SBX | 1 (have) → M13 | 2 → M15 · 3 → M22 |
| OBS | 1,5 → M11 · 2 → M12 | 3 → M15 · 4 → M22 |
| NFR | 1,2,3 → M15 · 4–7 → every milestone | — |

## How each milestone will be elaborated

When a milestone starts, it gets the same treatment as M0–M10:

1. **Plan entry:** the reading (Book chapters, papers, the relevant Claude Code docs), the build list with files, the Gym or D-Gym tasks it adds, a **definition-of-done table** with measured thresholds, and deliberate shortcuts with the milestone that will pay for each.
2. **Code:** in `hx`, one commit per coherent step. The free suite stays green, and new tests are added to it.
3. **Measurement:** a snapshot in `evals/snapshots/M1x*.json`. From M12 on, the scripted-session test bed is used. From M22, the D-Gym is too.
4. **README:** a "definition of done, as measured" section, and the tag `m1x`.
5. **Walkthrough:** `walkThrough/m1x-*.html` in the course repository, linked from the walkthrough index. It includes a "notes from building" section, as M8–M10 do.
