# hx CLI: specification sheet

*Part 2 of 3. Part 1 is the [Claude Code analysis](01-claude-code-analysis.md); Part 3 is the [milestone plan](03-milestones.md).*

This sheet says what the hx command-line agent **must do** to work as a daily coding agent in the way Claude Code does, while staying the measured, replayable harness the course built in M0–M10. Each requirement has an ID that the milestones cite, a priority, hx's **current status**, and an **acceptance check**: what has to be true for it to count as done.

**Priorities**
- **P0**: required for "daily driver v1". Without it, someone cannot do real work in their own repository.
- **P1**: expected of a serious tool; built in this track.
- **P2**: valuable, built if time allows, or left as an exercise.
- **OUT**: deliberately not built (see §21).

**Status** (as of hx `m10`)
- **Have**: exists and works.
- **Part**: exists in some form and needs to be extended or rewired.
- **New**: does not exist.

---

## 0. Principles (these constrain every requirement)

| ID | Principle |
|---|---|
| PR-1 | **The engine is not forked for the CLI.** The interactive CLI, print mode and the Gym drive the *same* session engine. A behaviour that only exists in the TUI is a bug. |
| PR-2 | **Every session is a trace, and every trace replays.** The JSONL trace is the transcript, the resume source and the evaluation record at once. New event types are added to the trace schema with replay support or an explicit "display-only" marking. |
| PR-3 | **The cached prefix is sacred.** Nothing a user does mid-session (a mode change, a slash command, a memory edit) may silently move the system prompt or tool block. If something must move it, the move is recorded and its cost is shown. |
| PR-4 | **Gate before execution, sandbox under the gate.** Rules and prompts are conveniences; the sandbox is the boundary. Deny wins. An unparseable command prompts. A gate that cannot decide blocks. |
| PR-5 | **The repository is untrusted.** Configuration, hooks, skills, agents, commands and MCP servers that come from the workspace are inert until the user trusts that folder. Text in the workspace is data, never instructions (M9). |
| PR-6 | **Provider-neutral.** Every feature works on OpenRouter, OpenAI and Anthropic adapters, or degrades with a stated reason (for example, images on a text-only model). |
| PR-7 | **Measured, not claimed.** Each milestone ships with checks that run without a human: unit tests, replay fixtures, and scripted sessions through print mode. "It felt fine" is not a definition of done. |
| PR-8 | **Files the user can read.** Settings are JSON. Memory, skills, agents and commands are Markdown. Transcripts are JSONL. No hidden databases. |
| PR-9 | **Compatible where it's cheap.** Where Claude Code has a reasonable file format (SKILL.md frontmatter, agent Markdown, hook JSON over stdin, `Tool(spec)` rules), hx uses the same shape under its own names, so a student's knowledge transfers in both directions. |

---

## 1. Architecture (target)

```
  hx (TUI)        hx -p (print)        Python API (hx.Session)      Gym / evals
      │                │                         │                       │
      └────────────────┴──────────┬──────────────┴───────────────────────┘
                                  ▼
                       Session runtime   (NEW)
   conversation state · send()/interrupt()/queue · persistence = trace ·
   resume/fork · checkpoints · background tasks · usage & cost ·
   typed event stream ──► renderers (TUI, text, json, stream-json)
                                  │
                                  ▼
                       Agent loop (core/loop.py, EXISTS, refactored)
   assemble → model (streaming) → policy gate → tools → hooks → compaction
      │            │                   │               │
  context.py   providers.py       policy.py +      tools/layer.py,
  memory.py    (+stream)          permissions      sandbox.py, egress
                                  (NEW rules/modes)
                                  │
                       Config & extension loaders (NEW/PART)
   settings scopes · trust store · HX.md hierarchy · skills · commands ·
   agents · hooks · MCP servers
```

The central refactor is to change `run_session(task) -> dict` into a **`Session` object** with `send(message)`, `interrupt()`, `events()`, and `resume(path)`. Every front end is then a thin consumer.

---

## 2. Session engine (SES)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| SES-1 | A `Session` holds a conversation across many user messages; each `send()` runs one turn (until the model stops calling tools) and appends to the same history. | P0 | New (`run_session` is one-shot, `loop.py:167`) | A 3-message scripted conversation runs; turn 2's request contains turn 1's exchange; replay reproduces all 3 turns byte-identically. |
| SES-2 | The session emits a **typed event stream**: turn start, assistant text delta, assistant message, tool call start/end, permission request/decision, hook fired, compaction, usage, error, turn end. Trace events and UI events come from the same source. | P0 | Part (trace events exist, no live stream) | Every event type has a schema; a renderer test consumes a recorded stream and produces a stable text rendering. |
| SES-3 | **Interrupt**: `interrupt()` stops the current model call or tool within ≤ 500 ms (tool process groups killed, M7), records an `interrupted` event, keeps completed work in history, and leaves the session ready for input. | P0 | Part (cancellation exists for subagents/tools) | Scripted test: interrupt during a `sleep 30` bash call; the session is idle within 1 s, history is valid, and the next `send()` works. |
| SES-4 | **Queued messages / steering**: a message sent while a turn is running is delivered after the current tool batch completes, within the same turn. | P1 | New | Test: queue a message during tool execution; it appears in the next model request of the same turn, before the turn ends. |
| SES-5 | **Persistence**: the session's trace is written incrementally to `~/.hx/projects/<project-key>/<session-id>.jsonl` (or `traces/` in Gym mode) and is complete after a crash up to the last finished event. | P0 | Part (traces written; location is repo-local) | `kill -9` mid-turn; the file parses and resume works from the last complete turn. |
| SES-6 | **Resume**: `hx --continue` (latest in this project) and `hx --resume <id\|name\|path>` rebuild the conversation from the trace and continue live; the first resumed request reuses the cached prefix. | P0 | Part (`core/replay.py` rebuilds) | Resume a recorded session and send one message: request 1 after resume has a cache read > 0 on providers that report it, and the history equals the pre-exit history. |
| SES-7 | **Fork**: `--fork-session` / `/branch` copies history into a new session ID; the original is untouched. | P1 | New | The fork's trace references its parent; the parent's file is unchanged by hash. |
| SES-8 | **Session naming & listing**: `/rename`, `hx sessions` lists sessions for this project (id, name, first prompt, age, turns, cost). | P1 | New | Listing matches the trace files on disk. |
| SES-9 | Turn limits are **safety nets, not defaults**: interactive turns have no small cap; a configurable hard ceiling (default 200 tool rounds) and the existing no-progress detection stay. | P0 | Part (`MAX_TURNS = 25`) | A 60-round scripted task completes interactively; a runaway loop still stops with a recorded reason. |
| SES-10 | **Background tasks** have IDs: background shell commands (§9) and background subagents (§14) are listed, can be inspected and stopped, and their completion is delivered to the model as a notification at the next turn boundary. | P1 | New | `/tasks` shows a running background command; stopping it kills its process group; its completion notice appears in the next request. |

## 3. Invocation and CLI surface (CLI)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| CLI-1 | `hx` with no arguments opens an interactive session in the **current directory** (the workspace). `hx "prompt"` opens it with a first message. | P0 | New | Running `hx` in any git repo opens the prompt; the workspace is `cwd`. |
| CLI-2 | `hx -p "prompt"` runs print mode (§4); stdin is read when piped (`cat log \| hx -p "explain"`), capped at 10 MB. | P0 | New | The pipe example works; 11 MB stdin exits non-zero with a message. |
| CLI-3 | Flags: `--model`, `--provider`, `--permission-mode`, `--allowedTools`, `--disallowedTools`, `--add-dir`, `--continue/-c`, `--resume/-r`, `--fork-session`, `--name`, `--settings`, `--append-system-prompt[-file]`, `--system-prompt[-file]`, `--max-turns`, `--max-budget-usd`, `--output-format`, `--input-format`, `--verbose`, `--bare`, `--sandbox host\|docker\|…`, `--version`. | P0 (core set) / P1 (rest) | Part (`main.py`, `hx.py` subcommands) | `hx --help` lists them; each flag has a test. |
| CLI-4 | Existing subcommands stay: `hx eval`, `hx replay`, `hx trace show/stats/diff`. New: `hx sessions`, `hx config`, `hx mcp …` (§16), `hx doctor`. | P0 (keep) / P1 (new) | Part | The current README commands still work unchanged. |
| CLI-5 | `hx doctor` reports provider and key status, model tool-calling support, sandbox backend availability (Docker running?), config files found and their errors, trust state, and MCP server health. Read-only. | P1 | New | Each check has a pass and a fail fixture. |
| CLI-6 | Install as a command: `pipx install .` (or `uv tool install`) puts `hx` on PATH; Python ≥ 3.10; no root needed. | P0 | Part (`./hx` launcher only) | A clean venv install runs `hx --version` from another directory. |

## 4. Print / headless mode (HDL)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| HDL-1 | `--output-format text` (default) prints the final reply; `json` prints one object: `result`, `session_id`, `is_error`, `num_turns`, `duration_ms`, `usage` (input/output/cache read/cache write), `total_cost_usd`, `permission_denials[]`, `stop_reason`. | P0 | New | JSON validates against a committed schema. |
| HDL-2 | `--output-format stream-json` emits one JSON event per line from the SES-2 stream (`system/init` first, `result` last); `--include-partial-messages` adds text deltas. | P0 | New | Schema-validated; `init` lists the model, tools, MCP servers and permission mode. |
| HDL-3 | `--input-format stream-json` accepts user messages as JSON lines on stdin, making a **multi-turn programmatic session**. This is the channel the CLI's own test suite uses. | P0 | New | A scripted 3-turn conversation via stdin matches the SES-1 test. |
| HDL-4 | With no human present, an `ask` decision is **denied and reported** (hx already does this headless, `policy.py:224`), unless `--permission-mode` / `--allowedTools` allow it. `permission_denials` lists each one. | P0 | Have (deny); New (reporting) | A denied `curl` appears in `permission_denials` with its rule. |
| HDL-5 | `--max-turns`, `--max-budget-usd` stop the run with a recorded `stop_reason`. | P0 | Part (budgets exist in M5/M8) | Each limit trips on a scripted task. |
| HDL-6 | Exit codes: 0 success; 1 run failed (model error, limit hit); 2 usage error (bad flags, before the run); 130 on SIGINT; 143 on SIGTERM. On SIGTERM: kill tool process groups, run `SessionEnd` hooks, flush the trace. | P0 | New | One test per code. |
| HDL-7 | `--bare`: no hooks, skills, commands, agents, MCP or HX.md: the reproducible mode for scripts and for the Gym. | P1 | Part (Gym already controls this explicitly) | `--bare` trace's `session_start` shows no extensions and no memory. |
| HDL-8 | `--json-schema <schema>`: the final answer is validated JSON in `structured_output`. | P2 | New | Valid and invalid schema cases. |
| HDL-9 | The **Gym can run through `hx -p`** with results equal to `evals/run.py` (same pass/fail, same trace shape). | P1 | New | `hx eval --via-cli` dashboard matches the direct dashboard on replay. |

## 5. Interactive terminal UI (TUI)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| TUI-1 | **Prompt input**: line editing, persistent per-project history (↑/↓, Ctrl+R search), multi-line (`\`+Enter, Ctrl+J, Shift+Enter where the terminal supports it), paste of large blocks, Ctrl+G opens `$EDITOR`. | P0 | New | pexpect-driven tests for each input path. |
| TUI-2 | **Streaming render**: assistant text streams as it arrives, rendered as Markdown (code blocks highlighted) once a block completes. | P0 | New (needs MOD-2 streaming) | Time-to-first-visible-token ≤ provider TTFT + 100 ms on a recorded stream. |
| TUI-3 | **Tool activity**: each tool call shows one line (tool, key argument, status, duration); output is collapsed to a few lines with a count of hidden lines; `Ctrl+O` toggles a full transcript view. | P0 | New | Golden-text rendering tests from recorded event streams. |
| TUI-4 | **Edit diffs**: `edit_file`/`write_file` results render as a coloured unified diff (path, +/- counts). | P0 | New | Golden diff rendering test. |
| TUI-5 | **Permission prompt**: inline dialog naming the tool, the exact command/path and the rule that triggered it, with options: Yes · Yes, and don't ask again for `<suggested rule>` · No (and tell hx what to do instead). Esc = No. | P0 | New (policy has `approve` hook point) | Each option produces the right decision and, for "don't ask again", the right persisted rule (PRM-6). |
| TUI-6 | **Keys**: Esc interrupts (SES-3); Esc Esc on an empty prompt opens rewind (CKP-3); Ctrl+C clears input, a second press exits; Ctrl+D exits on empty input; Shift+Tab cycles permission mode; Ctrl+T toggles the task list; Ctrl+B backgrounds the running bash call. | P0 (Esc, Ctrl+C/D, Shift+Tab) / P1 (rest) | New | pexpect tests per key. |
| TUI-7 | **Input modes**: `/` commands with completion (§7); `!cmd` runs a shell command directly (through the sandbox, not the model) and adds the command and output to context; `@path` mentions with path completion insert file contents (or a directory listing) as context. | P0 (`/`) / P1 (`!`, `@`) | New | Each mode has a test; `@` respects read deny rules. |
| TUI-8 | **Status footer**: model, permission mode, context used (% of budget), session cost, and a background-task count. | P0 | New | Values match the session's usage events. |
| TUI-9 | **Startup banner**: workspace, model and provider, sandbox backend, trust state, memory files loaded, and a warning when the sandbox is `host` with egress off. | P0 | New | Banner text test. |
| TUI-10 | Works in a plain 80-column terminal with no colour (`NO_COLOR`), and degrades to line mode when stdout is not a TTY. | P1 | New | Tests with `NO_COLOR=1` and with piped stdout. |
| TUI-11 | Custom status line: a user script gets session JSON on stdin and prints the footer. | P2 | New | Script-output test. |
| TUI-12 | Vim editing mode; image paste. | P2 | New | n/a |

## 6. Configuration and trust (CFG, TRU)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| CFG-1 | Settings files (strict JSON), highest precedence first: `--settings` → `.hx/settings.local.json` (git-excluded) → `.hx/settings.json` (committed) → `~/.hx/settings.json`. Environment variables (`HX_*`, as today) override specific keys only. | P0 | New (config is env vars in `core/config.py`) | Precedence table test, one case per pair of layers. |
| CFG-2 | **Merge rules**: lists (permission rules, hooks, additional dirs) concatenate across layers; scalars take the highest layer; **security-relevant keys take the most restrictive value from any layer** (for example, `sandbox.required: true` anywhere wins). | P0 | New | Merge tests include a restrictive-wins case. |
| CFG-3 | Keys (v1): `model`, `provider`, `permissions{allow,ask,deny,defaultMode,additionalDirectories}`, `sandbox{backend,egressAllow,…}`, `hooks`, `env`, `contextBudget`, `autoCompact`, `maxToolRounds`, `cleanupPeriodDays`, `attribution`. A JSON Schema is committed and validated on load; errors name the file and key. | P0 | New | Invalid file → clear error, session refuses to start (except with `--bare`). |
| CFG-4 | `hx config get/set/list` and `/config` read and write keys in the chosen scope. | P1 | New | Round-trip test. |
| TRU-1 | **Folder trust**: the first time hx runs in a folder it asks whether to trust it. The answer is stored in `~/.hx/trust.json`, keyed by real path. Until trusted, the workspace's `.hx/settings*.json`, hooks, skills, commands, agents and MCP servers **do not load**, and the banner says so. | P0 | New (M9 refuses workspace extensions outright) | An untrusted fixture repo with a malicious hook: hook not run; after trusting, it runs. |
| TRU-2 | Workspace settings **cannot raise privilege**: `defaultMode: bypassPermissions`, sandbox loosening, and egress allowlist additions from `.hx/settings.json` are ignored with a warning, even when trusted, unless confirmed once in the TUI and recorded in the user layer. | P0 | New | Committed `bypass` mode is ignored; a warning is shown and traced. |
| TRU-3 | Print mode does **not** auto-trust. It honours existing trust and otherwise runs with workspace config ignored. `--trust-workspace` opts in explicitly. *(Deliberate difference from Claude Code, which treats `-p` as trusted.)* | P0 | New | `hx -p` in an untrusted fixture ignores its hooks. |

## 7. Slash commands (CMD)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| CMD-1 | Built-ins (P0): `/help`, `/clear` (new session), `/compact [focus]`, `/context`, `/cost`, `/model [name]`, `/permissions`, `/resume`, `/rewind`, `/status`, `/exit`. | P0 | New | Each has a test through the stream-json channel (commands are messages). |
| CMD-2 | Built-ins (P1): `/init` (draft an HX.md from the codebase), `/memory` (list/open memory files), `/diff` (working-tree diff), `/export [file]`, `/add-dir`, `/plan`, `/tasks`, `/hooks`, `/skills`, `/agents`, `/mcp`, `/rename`, `/branch`, `/config`, `/doctor`. | P1 | New | Same. |
| CMD-3 | **Custom commands**: `.hx/commands/<name>.md` and `~/.hx/commands/<name>.md`; frontmatter `description`, `argument-hint`, `allowed-tools`, `model`; body substitution `$ARGUMENTS`, `$1…$9`; subdirectories namespace as `/dir:name`. Workspace commands require trust (TRU-1). | P1 | New | Fixtures for each substitution form. |
| CMD-4 | `` !`cmd` `` pre-execution in command bodies runs **through the policy gate and sandbox** (unlike Claude Code, where `PreToolUse` does not see it); failure aborts the command. | P2 | New | A denied command blocks the expansion with a message. |
| CMD-5 | A command is recognised only at the start of the input; commands typed mid-turn wait for the turn to end (except `/status`, `/cost`, `/tasks`, `/context`, which run immediately). | P1 | New | Queue-ordering test. |

## 8. Permissions and policy (PRM)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| PRM-1 | **Modes**: `default` (ask for edits, non-read-only shell and network), `acceptEdits` (edits and in-workspace file-management commands auto-approved), `plan` (read-only tools only; writes blocked by the gate), `dontAsk` (anything that would ask is denied), `bypass` (no asks; deny rules and the sandbox still apply; refused when running as root without the docker backend). | P0 | New (policy has allow/deny/ask/modify) | Decision-table tests: every mode × {read, edit, safe shell, unlisted shell, network shell, destructive shell}. |
| PRM-2 | **Rules** `Tool` / `Tool(spec)` in `allow`, `ask`, `deny`; tools `bash`, `read_file`, `edit_file` (covers write), `grep`, `web_fetch`, `skill`, `agent`, `mcp__server__tool`. Bash specs use prefix wildcards (`bash(npm run test *)`); path specs use gitignore-style globs anchored to the settings file's project (`edit_file(src/**)`), `~/`, or `//` for absolute paths. | P0 | New | A grammar test file with at least 40 cases. |
| PRM-3 | **Evaluation order**: built-in hard denies (M3/M9: escapes, protected paths, egress) → deny rules → ask rules → allow rules → mode default. First match wins; specificity does not reorder. A hook `allow` never overrides a deny. | P0 | Part (built-in rules exist in `policy.py`) | Order tests include a broad-deny-beats-narrow-allow case. |
| PRM-4 | Bash matching reuses hx's **parsing gate** (bashlex, M3): compound commands are split and **each** subcommand must pass; wrappers (`timeout`, `nice`, `nohup`, `env X=…`) are stripped; unparseable commands and commands over 10,000 characters always ask; the read-only set (ls, cat, head, tail, grep, rg, find, wc, diff, stat, pwd, read-only git) is allowed in every mode. | P0 | Part (bashlex parse exists) | Cases: `ls && rm -rf x` asks, `timeout 5 npm test` matches `bash(npm test *)`, and a `$(…)` injection asks. |
| PRM-5 | **Paths**: file tools are confined to the workspace and `additionalDirectories`; reads outside ask; writes outside are denied in every mode except via an explicit allow rule. Protected paths (`.hx/settings*`, `.git/hooks`, shell rc files, credential directories) are never writable by the agent. | P0 | Part (workspace confinement and `DENY_DIRS` exist) | Escape suite extended with config-file writes. |
| PRM-6 | **Learned approvals**: "don't ask again" writes the suggested rule to `.hx/settings.local.json` (bash and web rules, persistent) or to session memory (edit approvals, this session only). The suggested rule is the **narrowest prefix that matches**, never a bare `bash`. | P0 | New | The suggested rule for `npm run test -- -k foo` is `bash(npm run test *)`. |
| PRM-7 | Every decision is traced (`policy_decision` exists): rule, source file, mode, and whether a human answered. `/permissions` lists effective rules with their source files. | P0 | Part | Trace contains the source file for each rule-driven decision. |
| PRM-8 | Taint-aware escalation (M9) still applies: after the agent reads untrusted content, outward actions escalate to ask even if allowed. | P0 | Have (M9) | M9 taint tests pass unchanged through the new policy path. |
| PRM-9 | An `auto` mode in which a small classifier model reviews asks. | P2 | New | n/a |

## 9. Tools (TOOL)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| TOOL-1 | Keep the M2 tool contracts: `read_file` (numbered lines, offset/limit, long-line cap), `edit_file` (exact unique match, read-before-edit enforced, optional replace-all), `write_file` (must read before overwriting an existing file), `grep`, `list_dir` (with glob), `bash`. | P0 | Have | Existing tests stay green. |
| TOOL-2 | `bash` gets: a **persistent working directory** across calls within a session, a timeout parameter (default 120 s, max 600 s), and `run_in_background` returning a task ID whose output goes to a file readable with `read_file`. | P0 (timeout, cwd) / P1 (background) | Part (`TIMEOUT_S = 60`, no persistent cwd) | `cd sub && …` then `pwd` in the next call shows `sub`; a background `sleep` is listed and killable. |
| TOOL-3 | `glob` as a first-class tool (or `list_dir` documented as the glob tool), with gitignore respected and result caps. | P1 | Part | Caps and gitignore tests. |
| TOOL-4 | `todo` / task-list tool (see PLN-2). | P1 | New | — |
| TOOL-5 | `ask_user` (multiple choice plus free text); unavailable in print mode with no human. | P1 | New | Absent from the tool list under `-p` without stream input. |
| TOOL-6 | `web_fetch(url, question)`: fetches through the egress proxy (allowlist plus approval), converts HTML to text, and **answers the question with a separate small-model call** so raw page text never enters the main context; result marked as untrusted data (taint). | P1 | New | An injection page fixture: the instruction does not reach the main model verbatim; taint is set. |
| TOOL-7 | `web_search(query)` through a configurable backend (provider-native where available, or a search API key). | P2 | New | n/a |
| TOOL-8 | Large tool outputs over the cap are saved to a session file, and the model receives a preview plus the path. | P1 | Part (truncation exists) | 1 MB output → file plus preview; replay identical. |
| TOOL-9 | Read images (png/jpg) as image content for models that accept them. | P2 | New | n/a |
| TOOL-10 | Independent read-only tool calls in one reply run concurrently. | P2 | New | Results ordered by call ID; replay identical. |

## 10. Context, memory and compaction (CTX)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| CTX-1 | **HX.md hierarchy**: `~/.hx/HX.md` (user; on by default for the CLI, off in the Gym) → HX.md files from the repo root down to `cwd` → `HX.local.md` (git-excluded). Delivered as the opening user message, not in the system prompt (cache, PR-3). | P0 | Part (`core/memory.py`: discovery, imports, caps) | Order test; the Gym stays machine-independent. |
| CTX-2 | **Nested HX.md files load on demand** when the agent first reads or edits a file in that subtree, as an appended system-reminder message (never by rewriting the prefix). | P1 | New | A fixture with `pkg/HX.md`: it appears after the first read in `pkg/`, and the cache prefix is unchanged. |
| CTX-3 | `AGENTS.md` is read when no HX.md exists (configurable). | P1 | New | Fixture. |
| CTX-4 | **Git snapshot at session start**: branch, short status (capped), and the last 5 commit subjects, in the opening message. | P0 | New | Present in `session_start` and in request 1. |
| CTX-5 | **Auto-compaction** (M5) triggers on the real model window (known per model, overridable) and the configured budget; `/compact [focus]` compacts on demand with focus instructions; a `## Compact instructions` section in HX.md is passed to the summariser. | P0 | Part (M5 trigger/cut/summary) | Manual and auto compaction both traced; focus text appears in the summariser request. |
| CTX-6 | `/context` shows token usage by category (system, tools, memory, skills listing, MCP definitions, messages, tool results) against the budget. | P0 | New (the estimator exists, M5) | The breakdown sums to within 5% of the provider-reported input tokens on a recorded session. |
| CTX-7 | **File-changed reminders**: if a file the agent read changes on disk (user edit) before the agent edits it, the next request carries a short reminder, and read-before-edit requires a re-read. | P1 | New | Fixture: an external edit between turns triggers the reminder. |
| CTX-8 | **Auto memory**: the agent can save typed notes (`user/feedback/project/reference`) to `~/.hx/projects/<key>/memory/` with an index, and the first N lines of the index load at session start. | P2 | New | n/a (connects to Book Part 5) |
| CTX-9 | Path-scoped rules (`.hx/rules/*.md` with `paths:` globs) load when a matching file is touched. | P2 | New | n/a |

## 11. Checkpoints and rewind (CKP)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| CKP-1 | Every user message opens a **checkpoint**. Before `edit_file`/`write_file` first changes a file within that checkpoint, its prior content (or its absence) is snapshotted to `~/.hx/projects/<key>/checkpoints/<session>/`. | P0 | New | Property test: random edit sequences, then restore → byte-identical tree for tracked files. |
| CKP-2 | `/rewind` lists checkpoints (prompt text, files changed). Actions: **restore code and conversation**, **conversation only**, **code only**. Restoring the conversation truncates history to that point and records a `rewind` event (replay understands it). | P0 | New | Each action is tested; the trace after a rewind replays. |
| CKP-3 | Files changed **only by bash** are not restorable. The rewind menu lists them as "changed outside hx's edit tools". *(Optional P2: a git-stash-based full-tree checkpoint when the workspace is a git repo.)* | P0 (report) / P2 (git) | New | `bash: echo x > f` appears in the "not restorable" list. |
| CKP-4 | Restoring code warns when a file was changed externally after the checkpoint, and asks before overwriting it. | P1 | New | Fixture. |
| CKP-5 | Checkpoints survive resume and are garbage-collected after `cleanupPeriodDays` (default 30). | P1 | New | GC test. |

## 12. Planning, tasks, questions (PLN)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| PLN-1 | **Plan mode** = permission mode `plan` plus an `exit_plan(plan)` tool. Calling it shows the plan for approval (approve → switch to `default` or `acceptEdits`; reject with feedback → stay in plan). `/plan [task]` enters it. | P1 | New | Gym run in plan mode: zero write executions; the approval flow is tested via stream-json. |
| PLN-2 | **Task list**: a `todo` tool that takes the full list (`content`, `status: pending/in_progress/completed`); the UI shows it (Ctrl+T); it survives compaction (protected like the M5 ledger) and resume. | P1 | New | The list survives a forced compaction verbatim. |
| PLN-3 | `ask_user` (TOOL-5) shows a multiple-choice dialog; the answer returns as the tool result. | P1 | New | stream-json test. |
| PLN-4 | Bridge to M8: `/autopilot` (or `hx run --loop`) runs the M8 plan-and-shift loop from the CLI with live progress. | P2 | Part (workflows exist) | n/a |

## 13. Hooks (HK)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| HK-1 | Events: `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `PostToolUse`, `Stop`, `SubagentStop`, `PreCompact`, `Notification`, `SessionEnd`, all wired. | P1 | Part (9 names, 6 wired, `ext/hooks.py:45`) | One fixture hook per event; trace shows `hook_fired`. |
| HK-2 | **Protocol**: JSON on stdin (`session_id`, `transcript_path`, `cwd`, `permission_mode`, `hook_event_name`, event fields). Exit 0 = ok (stdout JSON parsed if it is a single object); **exit 2 = block, stderr is the reason shown to the model**; other = non-blocking error. JSON output supports `decision`, `reason`, `additionalContext`, and for `PreToolUse` `permissionDecision` (allow/deny/ask) and `updatedInput`. | P1 | Part (hx has its own decision protocol) | Compatibility fixtures; a Claude Code-style hook script runs unmodified under hx's event names. |
| HK-3 | Hooks are configured in settings (`hooks: {Event: [{matcher, hooks:[{type:"command", command, timeout}]}]}`), merged across layers; workspace hooks require trust. | P1 | Part | Layer-merge and trust tests. |
| HK-4 | Keep hx's safety semantics: `PreToolUse` and `Stop` fail closed on timeout or crash; other events fail open; hooks run in the sandbox with scrubbed environment (M6/M9). | P0 | Have | Existing hook tests stay green. |
| HK-5 | `prompt`-type hooks (a small model judges). | P2 | New | n/a |

## 14. Skills, subagents, background work (SKL, AGT)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| SKL-1 | Skills from `~/.hx/skills/` (user) and, **with trust**, `.hx/skills/` (project), in SKILL.md format (frontmatter `name`, `description`, `allowed-tools`, `disable-model-invocation`). M7's progressive disclosure (levels 1–4) is unchanged. | P1 | Part (operator dir only, by M9 design) | Untrusted project skill not listed; trusted one listed. |
| SKL-2 | Skills are user-invocable as `/skill-name args` (same mechanism as CMD-3). | P1 | New | Test. |
| SKL-3 | A skill's `allowed-tools` grants approvals only for the turn that invoked it. | P2 | New | n/a |
| AGT-1 | **Agent definitions**: `~/.hx/agents/*.md` and, with trust, `.hx/agents/*.md`; frontmatter `name`, `description`, `tools`, `model`, `permissionMode`, `maxTurns`; the body is the system prompt. | P1 | Part (M7 `search` agent is built in) | Definition-loading tests; a bad definition is reported by `hx doctor`. |
| AGT-2 | Built-in agents: `explore` (read-only, cheap model, no HX.md) and `general` (all tools). The model calls one through an `agent(type, prompt)` tool; only the final report returns (M7). | P1 | Part | The R ≫ S + E measurement from M7 is re-run on the new tool. |
| AGT-3 | Parallel subagents: several `agent` calls in one reply run concurrently with separate traces, under the parent's budget. | P1 | Part (`fan_out()` exists) | Concurrency test; budget enforced. |
| AGT-4 | Background subagents (SES-10) and resuming a finished subagent by ID with its history. | P2 | New | n/a |

## 15. Models, streaming, cost (MOD)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| MOD-1 | Keep the three adapters (OpenRouter, OpenAI, Anthropic) and `--provider/--model` selection; `/model` switches mid-session and records a `model_switch` event with the cache-cost consequence. | P0 | Part | Switch test; replay honours the switch. |
| MOD-2 | **Streaming** for all three adapters (SSE), yielding text deltas and tool-call deltas; the assembled final message is what gets traced and replayed (deltas are display-only, PR-2). | P0 | New (`complete()` only) | Streamed and non-streamed final messages are identical on recorded fixtures. |
| MOD-3 | **Usage & cost**: per-request input, output, cache-read and cache-write tokens; cost from a committed pricing table (or OpenRouter's reported cost); session and per-model totals; `/cost` shows them; print-mode JSON reports `total_cost_usd`. | P0 | Part (usage traced) | Totals equal the sum of the trace's usage events. |
| MOD-4 | Retries with backoff for overload, 5xx and rate limits (M1/M5 `Retrying` exists), surfaced as `api_retry` events in the UI and in stream-json. | P0 | Part | A fault-injection test shows the retry event and recovery. |
| MOD-5 | Fallback model chain for availability errors only (`--fallback-model`), for the current turn only. | P2 | New | n/a |
| MOD-6 | Per-model context window table (for CTX-5/6) and tool-calling capability check at startup (refuse models without tool calling). | P0 | Part | `hx doctor` fixture. |
| MOD-7 | Effort / reasoning controls where the provider supports them. | P2 | New | n/a |

## 16. MCP client (MCP)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| MCP-1 | Connect to MCP servers over **stdio** and **streamable HTTP**; list tools; call tools; tools are named `mcp__<server>__<tool>`. | P1 | New | The reference `filesystem` and `fetch` servers work end to end. |
| MCP-2 | Config: `.hx/mcp.json` (project, trust plus per-server approval) and `~/.hx/mcp.json` (user), `${VAR}` expansion; `hx mcp add/list/remove/get`; `/mcp` shows status. | P1 | New | Scope and approval tests. |
| MCP-3 | MCP calls go through the **same policy gate** (rules `mcp__server__*`), and their outputs are **tainted** (M9) and size-capped (TOOL-8). Stdio servers run in the sandbox. | P1 | New | Injection-suite cases with a malicious MCP server. |
| MCP-4 | Replay: recorded MCP results replay without the server (like tool results today). | P1 | New | Replay test with the server absent. |
| MCP-5 | Deferred tool loading (names only, plus a `tool_search` tool) when MCP tool definitions exceed a share of the budget. | P2 | New | n/a |
| MCP-6 | OAuth for remote servers; resources via `@server:uri`; prompts as commands. | P2 | New | n/a |

## 17. Git and workspace (GIT)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| GIT-1 | The git snapshot (CTX-4); `/diff` shows the working-tree diff. | P0 / P1 | New | — |
| GIT-2 | When the agent commits, the message ends with a configurable attribution line (`attribution` setting; can be empty). | P2 | New | n/a |
| GIT-3 | `--worktree <name>` starts the session in a new git worktree under `.hx/worktrees/`. | P2 | New | n/a |
| GIT-4 | Never run `git push`, `git reset --hard`, or force operations without an ask, whatever the mode (built-in ask rules). | P0 | Part (M3 `shell.outward`, `shell.destructive`) | Policy tests. |

## 18. Sandbox and egress (SBX)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| SBX-1 | Backends: `docker` (recommended; M3/M9 boundary) and `host` (with the M9 egress proxy); the banner and `hx doctor` state the backend and its known gaps (`HOST_GAPS`). | P0 | Have | Escape suite (37 cases) passes on both. |
| SBX-2 | Interactive network approval: a network command not on the allowlist **asks** in the TUI (instead of the headless deny), and "don't ask again" adds the domain to the local egress allowlist. | P1 | Part (egress allowlist exists) | Test with a local HTTP fixture server. |
| SBX-3 | Docker backend start-up cost amortised: one long-lived container per session (not per command), with a persistent shell for TOOL-2's cwd. | P1 | Part | Per-command overhead under 100 ms after warm-up. |
| SBX-4 | macOS `sandbox-exec` / Linux `bwrap` native backend. | P2 | New | n/a |

## 19. Observability and evaluation (OBS)

| ID | Requirement | Pri | Status | Acceptance check |
|---|---|---|---|---|
| OBS-1 | `hx trace show/stats/diff` work on interactive sessions (multi-turn, rewinds, model switches). | P0 | Part | Existing trace tests plus multi-turn fixtures. |
| OBS-2 | **The CLI's own test bed**: a scripted-session harness that drives `hx -p --input-format stream-json` with recorded models (replay) to test commands, permissions, rewind and plan mode without API cost. | P0 | New | Runs in the free suite. |
| OBS-3 | A pexpect-based TUI smoke suite (keys, prompts, rendering) on recorded model streams. | P1 | New | Runs in the free suite. |
| OBS-4 | **Dogfood metrics**: a small set of real-repo tasks (the "D-Gym") run through the CLI and report pass rate, cost, turns, interrupts and approvals per task. | P1 | New | Dashboard row per milestone from M11 on. |
| OBS-5 | No telemetry leaves the machine. Traces stay local; the redaction rules (login name, home directory) apply to interactive traces too. | P0 | Have (redaction) | `test_trace_redaction` covers interactive traces. |

## 20. Non-functional requirements (NFR)

| ID | Requirement | Pri |
|---|---|---|
| NFR-1 | Cold start to an interactive prompt ≤ 1.0 s on a laptop (lazy-import providers, MCP connects in the background). | P0 |
| NFR-2 | Interrupt latency ≤ 500 ms to idle (SES-3); a killed tool leaves no orphan processes. | P0 |
| NFR-3 | The TUI stays responsive (input accepted) while the model streams and tools run. | P0 |
| NFR-4 | Platforms: macOS and Linux, Python ≥ 3.10. Windows: print mode best-effort; TUI out of scope. | P0 |
| NFR-5 | New dependencies are justified per milestone. Expected: `prompt_toolkit` (input), `rich` (rendering), `mcp` (client SDK). Nothing that phones home. | P0 |
| NFR-6 | The free test suite stays free and under 5 minutes; live tests stay out of it (see the `hx-live-tests` memory rule). | P0 |
| NFR-7 | Every new module has a module docstring that teaches. It names its milestone and the Book chapter it implements, as M0–M10 modules do. | P0 |

## 21. Out of scope (OUT)

These are deliberately not built. Each is either product surface that depends on a vendor's cloud, or breadth that teaches nothing new:

- Cloud, remote, teleport and background-daemon sessions; mobile, desktop and IDE front ends; Remote Control.
- claude.ai integrations: artifacts, connectors, plugin and skill catalogs, usage plans, login/OAuth to a vendor account.
- Plugin packaging and marketplaces (§8 of the analysis). hx's extension points are directories; packaging is left as an exercise.
- Agent teams, scheduled tasks/cron, `/loop`, voice, themes, the radio, spellcheck, emoji completion.
- LSP code intelligence, Chrome/browser control, PowerShell, notebooks.
- Output-style catalogs. A single `--append-system-prompt` covers the need.

## 22. Decisions to settle during implementation

1. **TUI stack.** Recommended: `prompt_toolkit` for input plus `rich` for rendering, in inline "classic" mode (scrollback, not full screen). Textual is the alternative if a full-screen view is wanted later.
2. **Config directory names.** `~/.hx/` and `.hx/` (proposed). Migration of the current `HX_*` env vars: keep them as overrides.
3. **Where session traces live.** `~/.hx/projects/<key>/` for the CLI, while the Gym keeps `traces/` in the repo. One writer, two roots.
4. **Workspace skills, hooks and agents.** M9 refused them on principle. This spec admits them **behind trust** (TRU-1) and **never with privilege raises** (TRU-2). The milestone that does this must re-run the M9 injection suite and show the ASR does not regress.
5. **Pricing source.** A committed table, refreshed per release, plus OpenRouter's reported cost when available.
6. **Web search backend.** Provider-native search if the adapter supports it, else a pluggable API. Deferred to P2.
