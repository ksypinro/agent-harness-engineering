# Claude Code, analysed: what a coding-agent CLI actually is

*Part 1 of 3 for the hx CLI track. Part 2 is the [spec sheet](02-spec.md); Part 3 is the [milestone plan](03-milestones.md).*

This document takes apart Claude Code, Anthropic's terminal coding agent, as an engineering artefact. The goal is not to copy it. The goal is to know which parts carry weight, so hx can be grown from a measured research harness into a tool someone uses every day.

**Sources.** The official docs at `code.claude.com/docs/en/*`, read on 2026-11-29: how-claude-code-works, interactive-mode, cli-reference, commands, headless, settings, permissions, permission-modes, tools-reference, sandboxing, checkpointing, security, hooks, skills, sub-agents, output-styles, plugins, memory, mcp, costs, statusline, model-config and common-workflows. Where a detail came from a summary of a page rather than its text, it is marked *(summary)*. Behaviour observed directly from inside a running Claude Code session (its tool contracts) is marked *(observed)*. Claude Code ships often. Exact numbers and flag names here are a snapshot and will drift, but the architecture will not.

---

## 1. The one-paragraph model

Claude Code is **a model inside a harness**. It is the same picture this course has drawn since chapter 0.1, now at production scale. The model only predicts text and tool calls. Everything else is the harness: a loop that runs tool calls and feeds results back, a context it assembles every turn, a permission system between "the model asked" and "the tool ran", a sandbox under the shell, a transcript on disk, and a large extension surface (hooks, skills, commands, subagents, MCP servers, plugins). The docs call it "the layer around the model". Almost every feature below is one of the harness planes the Book already names: loop, model interface, context, tools, execution environment, policy, observability. The rest are extensions on top of those planes.

```
            ┌──────────────── front ends ────────────────┐
            │ interactive TUI · print mode (-p) · SDK ·  │
            │ IDE / desktop / web (same engine)          │
            └──────────────────────┬─────────────────────┘
                                   │ events in / events out
┌──────────────────────────────────▼──────────────────────────────────┐
│ session runtime: transcript (JSONL) · resume/fork · checkpoints ·   │
│ queued input · background tasks · cost/usage accounting             │
├──────────────────────────────────────────────────────────────────────┤
│ agentic loop: assemble → call model → permission gate → run tools → │
│ append results → repeat; compaction; hooks at fixed points          │
├───────────────┬───────────────┬──────────────────┬──────────────────┤
│ context:      │ tools:        │ policy:          │ execution:       │
│ system prompt │ Read/Edit/    │ modes, rules,    │ shell, sandbox   │
│ CLAUDE.md     │ Write/Bash/   │ hooks, trust,    │ (Seatbelt/bwrap),│
│ memory, skills│ Grep/Glob/Web │ classifier       │ network proxy    │
│ listing, MCP  │ Agent/Skill/  │                  │                  │
│ tool names    │ Task*/MCP …   │                  │                  │
└───────────────┴───────────────┴──────────────────┴──────────────────┘
        config layer: settings scopes · CLAUDE.md hierarchy · plugins
```

---

## 2. The agentic loop

**Shape.** The docs describe three phases that blend: *gather context*, *take action*, *verify results*. There is no fixed order. The model chooses each next step from the previous tool result, and a question may only need gathering while a bug fix cycles all three many times. This is the ReAct loop the Book builds in 1.1, with no planner bolted on. Planning is a *mode* (§7), not a stage.

**One turn.** A user message starts a turn. The harness assembles the request (system prompt, tools, conversation), streams the model's reply, and runs any tool calls. It runs read-only calls concurrently where safe *(observed: multiple tool calls in one reply run in parallel when independent)*. It appends results and calls the model again. The turn ends when the model replies with no tool calls. There is **no turn cap by default** in interactive mode. `--max-turns` exists only in print mode.

**Steering without stopping.** This is one of the most important UX facts:

- `Esc` interrupts the running tool call or generation. Work done so far is kept, and the model waits for input.
- Typing a message and pressing Enter **mid-turn queues it**. Plain messages are delivered "as soon as the current tool calls finish, within the same turn". Slash commands and `!` shell commands wait until the turn ends.
- `Ctrl+C` interrupts. When idle, the first press clears input and the second exits.

The lesson for hx: the loop must accept new user input *between tool batches*, not only between turns. Today `run_session` takes one task string and runs to completion.

**Stopping is a decision, not a cap.** Interactive sessions end a turn when the model stops calling tools. Safety nets are a separate layer: Stop hooks that can block "done" and send the model back (capped at 8 continuations *(summary)*), budgets in print mode (`--max-budget-usd`), and a thrashing guard. If context refills right after each compaction, auto-compaction gives up after a few attempts and reports an error.

**Retries and fallback.** API errors are retried with backoff. Print mode emits `system/api_retry` events with `attempt`, `max_retries`, `retry_delay_ms`, `error_status` and an error category: `rate_limit`, `overloaded`, `server_error`, `max_output_tokens`, and others. A fallback chain (`--fallback-model sonnet,haiku`, at most three) handles overload and unavailability, for the current turn only. It is never used for auth, billing, rate-limit or request-size errors.

---

## 3. Context: what the model actually sees

**Contents of the window** (from how-claude-code-works): conversation history, file contents read, command output, CLAUDE.md files, auto memory, loaded skills, system instructions. The harness also adds things the user never typed:

- a **git status snapshot** at session start. It goes when the system prompt is replaced.
- **system reminders**, for example "this file changed on disk since you read it", the skills listing, and the attribution lines for commits and PRs.
- **CLAUDE.md delivered as a user message after the system prompt**, not as part of it. That keeps the system prompt stable and cacheable across projects.

**Prompt caching is a first-class design constraint.** Claude Code records the system prompt on the first request and reuses it (`--system-prompt-snapshot on`, the default). It has a `__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__` marker so a custom prompt can keep a static, cached part. `--exclude-dynamic-system-prompt-sections` moves per-user context into the first user message "for better cache reuse". MCP tool definitions are *deferred*: only their names enter context until `ToolSearch` loads one. Unloaded schemas don't swell the prefix. `/usage` reports cache read and write tokens, hit ratio, misses and their causes. M4 of hx taught exactly this ("pay for the prefix once"). Claude Code shows the same principle shaping product decisions.

**Compaction.** It happens automatically when the context nears the limit. Older history is summarised, while "requests and key snippets" are kept. `/compact [focus]` takes instructions, and a `# Compact Instructions` section in CLAUDE.md steers what survives. The window is configurable (`/autocompact`, `autoCompactWindow`, minimum 100K) *(summary)*. Skills that were loaded are re-attached after compaction, within a token budget *(summary: last 5,000 tokens per skill, 25,000 shared)*. The task list survives compaction. hx's M5 compaction (trigger, cut, validated summary, deterministic fallback, protected ledger) is in some respects *more* rigorous than what is documented here. Claude Code's lesson is the **operator controls**: manual compaction with a focus, and instructions that live in memory files.

**Visibility.** `/context` draws a coloured grid of what consumes the window (system, tools, MCP definitions, memory files, messages), with suggestions. A spinner shows a live output-token count. `/usage` (alias `/cost`) shows the session's cost, durations, lines changed and per-model tokens.

---

## 4. The tool layer

The tools reference lists about 50 tools. Most belong to cloud, desktop or claude.ai features. The core a coding agent needs is much smaller:

| Group | Tools | Contract highlights |
|---|---|---|
| Read | `Read` | Absolute path; returns numbered lines (`cat -n`); default up to 2,000 lines, with `offset`/`limit` for more; also reads images, PDFs (by page range) and notebooks *(observed)*. |
| Edit | `Edit`, `Write`, `NotebookEdit` | `Edit` is an **exact string replacement**. `old_string` must match uniquely, or `replace_all`. The file **must have been Read first** in this session or the call fails. `Write` refuses to overwrite a file it hasn't read *(observed)*. Permission rule `Edit(...)` covers all three. |
| Search | `Grep`, `Glob` | Grep is ripgrep-based. On macOS and Linux the default set now omits them in favour of shell `grep`/`find`/`rg` via Bash, which the read-only allowlist covers. |
| Shell | `Bash` (`PowerShell` on Windows), `Monitor` | Persistent working directory across calls; default timeout 2 min, max 10 min; `run_in_background` returns a task ID; output to a file Claude reads later. A command that hits its timeout moves to the background automatically. `Monitor` streams a background command's output lines back as events. |
| Web | `WebFetch`, `WebSearch` | WebFetch runs **a separate model call that summarises the page**, so the main model never sees raw page text. This is a prompt-injection defence. WebSearch is capped at 200 calls per session by default. |
| Orchestration | `Agent`, `SendMessage`, `TaskStop`, `Skill`, `ToolSearch` | Spawn a subagent, continue one, stop background work, load a skill, load deferred tools. |
| Interaction & planning | `AskUserQuestion`, `EnterPlanMode`, `ExitPlanMode`, `TaskCreate/Get/List/Update` (formerly `TodoWrite`) | Multiple-choice questions to the user; plan mode entry and exit with approval; a task checklist shown in the UI that persists across compaction and resume. |
| Code intelligence | `LSP` | Diagnostics, go-to-definition and references through language servers that plugins provide. |
| MCP | `mcp__<server>__<tool>`, `ListMcpResourcesTool`, `ReadMcpResourceTool` | Any number of external tools, named by server. |

Design observations:

1. **Read-before-edit is enforced in the tool, not requested in the prompt.** hx already does this (`ToolLayer` keeps per-session read state). Claude Code confirms it is a production invariant.
2. **Exact string replacement won.** There is no line-number patching and no diff format. hx's `edit_file(old_text, new_text)` already matches.
3. **Tool results can be too large.** MCP output over a limit (25,000 tokens by default) is saved to a file, and the model gets the path *(summary)*. hx's `MAX_OUTPUT` truncation with a marker is the same idea at smaller scale.
4. **"Background" is a general concept.** Shell commands, subagents and MCP calls longer than 2 minutes can all become background tasks with IDs, listed by `/tasks` and stopped by `TaskStop`. A completion notification starts a new turn.

---

## 5. Permissions: the gate between "asked" and "ran"

This is the part of Claude Code with the most careful engineering, and the part closest to Book chapter 1.7.

**Modes** (cycled with `Shift+Tab`, set by `--permission-mode` or `defaultMode`):

| Mode | Behaviour |
|---|---|
| `default` ("Manual") | Prompts before edits, shell commands and network requests. |
| `acceptEdits` | Auto-approves file edits and `mkdir/touch/rm/rmdir/mv/cp/sed` inside the working directories; still prompts for other shell commands, protected paths and critical-path removals. |
| `plan` | Read-only tools and read-only shell only; no source edits until the plan is approved through `ExitPlanMode`. |
| `auto` | A **classifier model** reviews each action instead of the user (now the default starting mode in terminal and VS Code). |
| `dontAsk` | Anything that would prompt is denied; allow rules and in-directory reads still run. Meant for unattended runs. |
| `bypassPermissions` | No prompts, except explicit `ask` rules and critical-path `rm`. Deny rules still apply. Refused when running as root outside a sandbox. Cannot be set from a project's committed settings. |

**Rules.** `Tool` or `Tool(specifier)` in `allow`, `ask` or `deny` lists. Examples: `Bash(npm run test *)`, `Read(./.env)`, `Edit(src/**)`, `WebFetch(domain:*.example.com)`, `mcp__github__*`, `Agent(Explore)`, `Skill(deploy *)`. **Evaluation is deny, then ask, then allow; the first match wins and specificity does not matter.** A broad deny beats a narrow allow.

The Bash matcher does real parsing:

- It splits compound commands on `&& || ; | |& &` and newlines, and requires **each subcommand** to be allowed.
- It strips wrappers (`timeout`, `nice`, `nohup`, `xargs` and similar) before matching.
- It treats a fixed set of read-only commands (`ls cat head tail grep find wc diff stat pwd`, read-only `git`) as always allowed.
- It prompts for anything it cannot parse, and for any command over 10,000 characters.

The docs say plainly that `Bash(curl *)` does not stop `/usr/bin/curl` or `sh -c 'curl …'`: rules are a convenience, and **the sandbox is the boundary**.

**Prompts that learn.** A prompt offers "Yes", "Yes, and don't ask again for: `npm test *`" and "No". Bash and WebFetch approvals persist per repository in `.claude/settings.local.json`; file-edit approvals last only for the session. A compound command saves one rule per subcommand, up to 5.

**Hooks can decide too.** A `PreToolUse` hook may return `allow | deny | ask | defer`, but an `allow` from a hook **does not bypass deny rules**. `PermissionRequest` hooks or `--permission-prompt-tool` can answer prompts in headless runs.

**Trust.** A folder seen for the first time shows a workspace trust dialog. Until it's accepted, the repository's hooks, `.mcp.json` servers, status line and `additionalDirectories` do not activate. `.mcp.json` servers get their own approval prompt as well. Print mode (`-p`) **treats the folder as trusted**, a deliberate convenience with an obvious cost. This is the same threat hx's M9 took seriously: content in a repository is data written by someone else, and here it is also configuration.

**Sandbox** (off by default, `/sandbox` to enable):

- It wraps Bash and its child processes in **macOS Seatbelt** or **Linux/WSL2 bubblewrap**.
- **Writes** are limited to the working directory, `$TMPDIR` and additional directories.
- **Reads** are mostly open, *including* `~/.ssh`, unless denied in config.
- Writes to the harness's own config are denied (`.claude/settings*`, hooks, `.mcp.json`, shell rc files, `.gitconfig`).
- **Network** goes through a proxy outside the sandbox that checks hostnames against `allowedDomains`, which starts empty. UDP and ICMP cannot leave.
- The model may retry with `dangerouslyDisableSandbox`. That **prompts again** unless policy forbids it (`allowUnsandboxedCommands: false`).

hx's M3 and M9 built the same pieces: a host or Docker backend, protected paths, an egress proxy with an allowlist, and secret scrubbing. The difference is OS-native, zero-setup isolation.

**Other prompt-injection safeguards:**
- WebFetch summarisation in a separate context.
- Network commands require approval.
- Unparseable commands prompt (fail-closed matching).
- External `@imports` in CLAUDE.md files require approval.
- The auto-mode classifier.

---

## 6. Configuration and memory

**Settings scopes** (strict JSON), highest precedence first:

1. managed: enterprise policy, MDM or server-managed
2. command line: `--settings`
3. project local: `.claude/settings.local.json`, git-excluded automatically
4. shared project: `.claude/settings.json`, committed
5. user: `~/.claude/settings.json`

**Lists merge across scopes; scalars take the highest.** Security keys are asymmetric: a *restrictive* value from any scope wins. Some values, such as `defaultMode: bypassPermissions`, are ignored when they come from project files, so a cloned repository cannot grant itself power. Settings reload live.

**CLAUDE.md, the memory hierarchy.** Files load at launch in this order: managed policy → `~/.claude/CLAUDE.md` → every `CLAUDE.md` and `CLAUDE.local.md` from the filesystem root **down to the working directory**, concatenated so closer files come later. CLAUDE.md files **in subdirectories load on demand** when Claude reads or edits a file there. `@path` imports work relative to the importing file, to a depth of 4, and are not parsed inside code spans. HTML comments are stripped. `.claude/rules/*.md` may carry `paths:` globs so a rule loads only when a matching file is touched. `AGENTS.md` is read when there is no CLAUDE.md. `/init` generates a starting file from the codebase.

**Auto memory.** Claude writes its own notes, typed `user | feedback | project | reference`, under `~/.claude/projects/<repo>/memory/`. The first 200 lines or 25 KB of `MEMORY.md` load at session start, and topic files are read on demand. This is the Book's Part 5 theme (continual learning) shipped as a product feature: memory written by the agent, filed by type, retrieved by index.

hx today: `core/memory.py` implements `HX.md` concatenation with `@imports`, cycle detection, a depth cap of 5 and a size cap. A user-global file is opt-in (`HX_MEMORY_USER=1`), so Gym runs stay machine-independent. Nested on-demand loading, path-scoped rules and auto memory are missing.

---

## 7. Planning, tasks and questions

- **Plan mode** is a *permission mode*, not a separate agent. Reads and read-only shell are allowed, and writes are blocked by the gate. The model researches, then calls `ExitPlanMode` with a plan that the user approves (`Shift+Tab` at the approval approves). `opusplan` uses a stronger model during planning and a cheaper one for execution. The lesson: **plan mode is policy plus one tool**. It needs no new loop.
- **Task list.** The model maintains a checklist (pending, in progress, completed) that the UI shows (`Ctrl+T`), which survives compaction and resume and can be shared between sessions. hx's M8 `workflows/` built a far heavier version (feature list, verification, shifts). The lightweight in-session version is missing.
- **AskUserQuestion.** Multiple-choice questions mid-turn, so the model can resolve ambiguity without ending its turn. It's unavailable when nobody can answer (`--permission-prompts none`).

---

## 8. The extension surface

Claude Code has five extension mechanisms. Each one answers a different question.

| Mechanism | Question it answers | Determinism |
|---|---|---|
| **Hooks** | "What must *always* happen at this point?" | Deterministic code |
| **Skills / commands** | "What does the model need to know to do X, only when doing X?" | Prompt text + scripts |
| **Subagents** | "What work should happen in a separate context?" | Model, isolated |
| **MCP** | "What external systems can the agent act on?" | External tools |
| **Plugins** | "How do I ship a bundle of the above?" | Packaging |

**Hooks.**
- **Events:** 34 in total. The core ones are `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `PostToolUse`, `PostToolUseFailure`, `Stop`, `SubagentStart`/`SubagentStop`, `PreCompact`/`PostCompact`, `Notification` and `SessionEnd`, plus file, config and model-switch events.
- **Handler types:** `command` (shell), `http`, `mcp_tool`, `prompt` (a small model judges) and `agent`.
- **Protocol:** JSON on stdin with `session_id`, `transcript_path`, `cwd`, `permission_mode`, the event name and event fields. Exit 0 means success (stdout is parsed if it is a single JSON object). **Exit 2 means block, and stderr is the reason the model sees.** Any other exit is a non-blocking error.
- **JSON output:** a hook may return `continue`, `stopReason`, `systemMessage`, `decision: block` and event-specific `hookSpecificOutput`. On `PreToolUse` that includes `permissionDecision`, `updatedInput` and `additionalContext`.
- **Matchers:** exact names, `|` lists or a regex.
- **Defaults and limits:** timeouts default to 600 s for command hooks. A Stop hook can block at most 8 times in a row.
- **Trust:** hooks from a project wait for folder trust.

hx has 9 event names and wires 6 (`PreToolUse`, `PostToolUse`, `Stop`, `PreCompact`, `SessionEnd`, `SubagentStop`), with `allow/block/modify` decisions, fail-closed `PreToolUse` and `Stop`, and fail-open for the rest. That is the same design, smaller.

**Skills and custom commands are one system now.**
- **Format:** `SKILL.md` with YAML frontmatter (`name`, `description`, `allowed-tools`, `model`, `context: fork`, `disable-model-invocation`, `paths` and more), placed in `~/.claude/skills/`, `.claude/skills/`, a plugin, or nested directories. `.claude/commands/*.md` still works as the legacy form.
- **Progressive disclosure:** names and descriptions enter the system prompt within a budget of about 1% of context. The full body enters the conversation when invoked and stays. Supporting files load when referenced, and scripts run without being loaded.
- **Arguments:** `$ARGUMENTS`, `$1`, named arguments.
- **Pre-processing:** `` !`cmd` `` runs a shell command *before* the prompt reaches the model.
- **Invocation:** the user types `/name`, or the model calls the `Skill` tool.

hx's M7 skills implement levels 1–4 of the same disclosure, but load **only from the operator's directory**, never from the workspace, on M9 security grounds. Claude Code loads project skills, gated by trust. That tension is a teaching moment.

**Subagents.**
- **Definition:** Markdown with frontmatter (`name`, `description`, `tools`, `model`, `permissionMode`, `maxTurns`, `skills`, `memory`, `isolation: worktree`, `background`). The body is the system prompt.
- **Built-ins:**
  - `Explore` is read-only and skips CLAUDE.md and git status.
  - `Plan` does read-only research.
  - `general-purpose` has all tools.
- **Context:** a fresh context (system prompt, delegation message, CLAUDE.md, git snapshot), *or* a **fork** that inherits the conversation and its prompt cache.
- **Result:** only the final report returns to the parent.
- **Running and resuming:** several can run in parallel or in the background, and `SendMessage` resumes one by ID with its history intact.

hx's M7 `search` subagent and `fan_out()` showed when this pays (R ≫ S + E). Definable agents, built-in roles, background runs and resumption are missing.

**MCP.**
- **Transports:** stdio, http (recommended; falls back to SSE) and WebSocket.
- **Scopes:** `local` (per user, per project), `project` (`.mcp.json`, committed, approval-gated) and `user`. Entries are not merged; the winner is used whole.
- **Naming:** tools are `mcp__server__tool`.
- **Context and size limits:** tool definitions are deferred behind `ToolSearch`, and output limits apply (25k tokens by default).
- **Extras:** OAuth, `${VAR}` expansion, resources via `@server:uri`, prompts as `/mcp__server__prompt`, idle timeouts, reconnect with backoff, and moving long calls to the background.

hx has no MCP client.

**Plugins and output styles.**
- **Plugins:** a plugin is a directory with `.claude-plugin/plugin.json` that bundles skills, agents, hooks, MCP and LSP servers, output styles and more. Marketplaces are git repositories with a catalog.
- **Output styles:** these replace the software-engineering part of the system prompt with another persona. Examples are "Explanatory" and "Learning", which leaves `TODO(human)` blocks for the user.

Both are distribution and persona layers. They matter for an ecosystem, not for a single-developer daily driver.

---

## 9. Sessions, state and undo

- **Transcript.** Each message, tool use and result is written as JSONL under `~/.claude/projects/<path>/`. Sessions are tied to a directory.
- **Resume and fork.** `--continue` (most recent here), `--resume <id|name|path.jsonl>` (or a picker), and `--fork-session` / `/branch` (copy into a new ID). `/rename` names a session. `/clear` starts a new one.
- **Checkpoints.**
  - **What's tracked:** every user prompt creates a checkpoint. Files are snapshotted **before Claude's edit tools change them**, for the 100 most recent checkpoints.
  - **Rewinding:** `Esc Esc` or `/rewind` opens a menu: restore code and conversation, conversation only, code only, or "summarise from here".
  - **Limits:** files changed only by Bash are **not** tracked, and subagent edits mostly aren't either. "Not a replacement for git."
- **Prompt history** is stored per working directory. Up-arrow recall reaches past sessions.
- **Background work** is cleaned up on exit. In print mode the CLI waits for it, by default up to 10 minutes idle.

hx is unusually well placed here: **its trace already is a JSONL transcript**, and `core/replay.py` already rebuilds a session from it. Resume amounts to replay followed by continuing live.

---

## 10. The interfaces

**Interactive TUI.** Input modes:
- `/` runs a command or skill.
- `!` runs a shell command, whose output enters context.
- `@` mentions a file, directory or MCP resource, with autocomplete.
- Images can be pasted.
- Multi-line input via `\`+Enter, Shift+Enter or Ctrl+J.

Keys:
- `Shift+Tab` cycles the permission mode, `Esc` interrupts, and `Esc Esc` opens rewind.
- `Ctrl+O` opens the transcript viewer, `Ctrl+R` searches history and `Ctrl+B` backgrounds a running command.
- `Ctrl+T` shows the task list, `Ctrl+G` opens `$EDITOR`, and `Alt+P`/`Alt+T` switch model and thinking.

There is also a vim mode and a status line: a user script that receives JSON (model, cwd, cost, context usage and more) and prints rows. The renderer streams text and shows each tool call as a compact line with the result collapsed. Edits are shown as diffs and permission prompts are inline dialogs.

**Print mode (`-p`).** One prompt in, a result out, then exit. It reads stdin when piped, up to 10 MB.
- **Output formats:** `text`, `json` (`result`, `session_id`, `total_cost_usd`, usage, `permission_denials`, optional `structured_output` validated by `--json-schema`) and `stream-json` (newline-delimited events: `system/init`, `assistant`, `user`, `stream_event` partials, `system/api_retry`, hook events, and a final `result`).
- **Input:** `--input-format stream-json` makes it a **multi-turn programmatic channel**.
- **Limits and exit:** `--max-turns` and `--max-budget-usd` apply only here. Exit 0 means success, non-zero means failure, and 143 means SIGTERM. On SIGTERM it kills the process tree and runs `SessionEnd` hooks.
- **`--bare`:** skips every customisation (hooks, skills, MCP, CLAUDE.md) for reproducible scripted runs. The docs call this the recommended mode for scripts.

**Agent SDK.** The same loop as a Python or TypeScript library. **IDE, desktop, web and cloud** are other front ends on the same engine. The architectural point is that **every front end consumes the same event stream**. The TUI is one renderer of it.

---

## 11. Models and cost

- **Choosing a model:** aliases (`sonnet`, `opus`, `haiku`, `opusplan`, `[1m]` variants) resolve per provider. Precedence is `/model`, then `--model`, then `ANTHROPIC_MODEL`, then settings.
- **Effort:** levels `low`…`max`, plus `ultrathink` for a single turn. Thinking is always on for current models.
- **Fallback:** a chain of models for availability errors only (see §2).
- **Cost:** computed **locally** from token counts at list prices, with cache reads and writes separated. Session totals reset on `/clear`, and print-mode JSON reports `total_cost_usd`.

hx's distinctive property, which Claude Code does not have, is **provider neutrality**: OpenRouter, OpenAI or Anthropic adapters, chosen by configuration. A cost meter therefore needs a pricing table per provider and model. OpenRouter can report cost per request.

---

## 12. What carries the weight

What should a serious reimplementation keep, and what is product surface? Distilled:

**Load-bearing (a daily driver fails without these):**
1. A multi-turn session with **mid-turn steering and a reliable interrupt**.
2. **Streaming output** and a readable rendering of tool activity and diffs.
3. **A permission gate with modes, rules and learnable approvals**, backed by a real sandbox. Without approvals the agent is either useless (everything denied, which is hx today) or reckless.
4. **Persistent transcripts with resume**, and **checkpoints with rewind**, so mistakes are cheap.
5. **Layered configuration and memory**, with a **trust boundary** for anything that comes from the repository.
6. **Context visibility and control**: `/context`, `/compact [focus]`, a cost meter and cache-aware assembly.
7. **Print mode with machine-readable output.** This is how the tool gets scripted, tested and embedded, and it is how hx's own evaluation will drive the CLI.

**Force multipliers (the second tier):**
8. Hooks with a stable JSON protocol; skills and custom commands; definable subagents with background runs.
9. MCP client (an ecosystem of tools for free).
10. Plan mode plus a task list plus AskUserQuestion.
11. Web fetch with summarisation; images.

**Product surface (skip or defer):** cloud and remote sessions, claude.ai integration (artifacts, connectors, plugin catalogs), mobile and desktop hand-off, voice, themes, the radio, agent teams, scheduled tasks, plugin marketplaces, LSP, Chrome integration, output-style catalogs.

**Engineering principles visible throughout:**
- **Determinism where it matters:** hooks and rules are code; the model is never trusted to enforce policy on itself.
- **Fail closed at the gate:** an unparseable command prompts, an unknown hook result on a gate blocks, and deny always wins.
- **Configuration from the repository is untrusted until the user says otherwise.**
- **Cache-aware context:** a stable prefix, deferred tool schemas, memory delivered as a message.
- **One engine, many renderers,** joined by an event stream.
- **Everything is a file the user can read and edit:** JSONL transcripts, Markdown skills, agents and memory, JSON settings.

The [spec sheet](02-spec.md) turns this into requirements for hx. It keeps hx's own principles (every event traced, every session replayable, every milestone measured) and states where hx deliberately differs.
