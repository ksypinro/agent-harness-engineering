# AdvanceHarnesses — Research Logbook

*A working logbook for the next expansion of the Agent Harness Engineering book. It records what I found, where it came from, how confident I am, and what each finding could become in the book. It is a research notebook, not finished prose: later passes will turn it into chapters.*

- **Started:** 2026-10-16
- **Scope requested:**
  1. A deep study of the DeepSeek Harness.
  2. Other current harnesses: Pi, Hermes, and the rest of the 2026 field.
  3. 2025–2026 harness research that the book doesn't yet cover.
  4. Harnesses for three agent types: deep research, long-running, and advanced planning.
- **Method:**
  - Primary sources first: source repositories (README, architecture docs, subsystem docs), arXiv full texts, and official documentation.
  - Blogs and news only to locate primary sources or to fill gaps, always flagged.
  - Raw notes and downloaded texts live in the session scratchpad (`adv/`, `papers/`).

### Confidence legend

| Mark | Meaning |
|---|---|
| ✅ | Read in a primary source during this session (the project's own repo or docs, or the paper's full text) |
| 🟡 | Secondary source only (news, blogs, third-party guides). Verify before it goes in the book |
| ⚪ | My prior knowledge, not re-checked this session. Verify before it goes in the book |

---

## Contents

1. [Headline findings](#1-headline-findings)
2. [DeepSeek Harness (dsh): deep study](#2-deepseek-harness-dsh-deep-study)
3. [DeepSeek's model side: how the models are shaped for harnesses](#3-deepseeks-model-side-how-the-models-are-shaped-for-harnesses)
4. [Pi](#4-pi)
5. [Hermes Agent](#5-hermes-agent)
6. [OpenClaw and the "claw" family](#6-openclaw-and-the-claw-family)
7. [The rest of the 2026 field: a comparison](#7-the-rest-of-the-2026-field-a-comparison)
8. [2025–2026 research the book doesn't cover yet](#8-20252026-research-the-book-doesnt-cover-yet)
9. [Deep research agent harnesses](#9-deep-research-agent-harnesses)
10. [Long-running agent harnesses](#10-long-running-agent-harnesses)
11. [Advanced planner harnesses](#11-advanced-planner-harnesses)
12. [Cross-cutting patterns (synthesis)](#12-cross-cutting-patterns-synthesis)
13. [Proposed book additions](#13-proposed-book-additions)
14. [Open questions and things to verify](#14-open-questions-and-things-to-verify)
15. [Source list](#15-source-list)

---

## 1. Headline findings

1. **DeepSeek open-sourced a harness, and it's the most architecturally ambitious open one so far.** DeepSeek Harness (`dsh`, `deepseek-ai/deepseek-harness`, MIT, developer preview) makes *everything* a plugin, including the agent loop itself. It sits on Cordis, a plugin kernel with its own formal paper from Peking University and DeepSeek-AI. That paper explicitly names self-evolving harnesses as a motivating use case.
2. **DeepSeek trains its models around harness behavior, not just for benchmarks.**
   - V3.2 introduced "thinking in tool-use" context rules and 1,827 synthesized agent environments.
   - V4 introduced an XML tool-call schema with a special `|DSML|` token, plus reasoning kept across user turns in tool-calling contexts.
   - V4 also runs DSec, a sandbox platform handling hundreds of thousands of concurrent sandboxes, and evaluates with a deliberately minimal internal harness (bash + file-edit).
3. **Two philosophies are converging.** Pi (minimal core, extensions) and dsh (maximal decomposition, plugins) both ended up with the same underlying primitives:
   - Hot-reloadable plugin runtimes: Pi's *Chord*, dsh's *Cordis*.
   - Code-mode tool calling: Pi's *Codemode*, dsh's *PTC*.
   - Durable, log-first sessions: *Pi Durable*, dsh's session log.
4. **Personal-agent harnesses (OpenClaw, Hermes, nanobot) are a distinct genre:**
   - long-lived gateways
   - messaging channels
   - persistent memory files
   - scheduled work
   - self-written skills

   Harness-Bench measured six of them: the same backends scored from 52.4 to 76.2 depending on harness.
5. **Research has moved from "does the harness matter" to "how, for whom, and at what cost":**
   - Planning guidance vs verification value under different liability (Zhang et al., Sep 2026).
   - Harnesses mainly affect *reliability*, not best-of-3 capability, in long-horizon R&D (Li et al., Aug 2026).
   - Failure evidence aggregated across tasks generalizes better than per-failure fixes (Ecdysis).
   - Harnesses generated per task by a trained model (JIT-Agent).
   - Harnesses improved per task *at test time without a verifier*, with lessons kept in a cross-task library (Google's Harness², Oct 2026; §8.3.1).
6. **Specialized harnesses share one move: state outside the context window.**
   - Deep research: iterative workspace reconstruction (IterResearch), summarize-and-restart (ReSum), discard-all resets (DeepSeek V3.2), file-system knowledge bases (FS-Researcher).
   - Long-running: Manage–Execute–Audit loops with a verified external task state (LongHorizon-Harness), durable commit-before-show runtimes (Pi Durable).
   - Planning: explicit subgoals with folded history (HIPIF), plans as files or recitation (Manus, Pi).

---

## 2. DeepSeek Harness (dsh): deep study

### 2.1 Identity and status

| Fact | Detail | Conf. |
|---|---|---|
| Name | DeepSeek Harness (`dsh`), "an open-source agent harness developed by DeepSeek AI" | ✅ README |
| Repository | `github.com/deepseek-ai/deepseek-harness`; docs at `deepseek-harness.github.io/deepseek-harness/` | ✅ README |
| License | MIT | ✅ README |
| Status | "Developer preview… THERE WILL BE COMPATIBILITY-BREAKING CHANGES." | ✅ README |
| Launch | `npx @deepseek-ai/dsh web` starts a Web UI at `127.0.0.1:3080`. Desktop app (Electron), headless, SDK (TS and Python) and ACP profiles also exist | ✅ README, architecture.md |
| Language | TypeScript monorepo (pnpm, Node ≥22.19), plus a Python SDK and a native addon | ✅ AGENTS.md |
| Release timing | InfoQ (20 Aug 2026) reports a developer preview v0.1. Third-party guides say 13 Aug 2026; some claim the harness was internal until the V4-Flash API launch on 31 Jul 2026 | 🟡 |
| Popularity | Medium claims 95k GitHub stars in 48 hours. Unverified | 🟡 |
| Safety stance | "has not undergone a security audit and must not be treated as secure or production-ready"; sandboxing "do[es] not guarantee isolation" | ✅ SAFETY.md |
| Early research use | The preregistered *Prompt-Induced Waste* study (arXiv 2608.01347, §6.1) swaps in `dsh 0.1.0rc7` with Claude Sonnet 5 held fixed. Wire capture showed the evaluated dsh composition "enabled aggressive reasoning by default on every ordinary request", so the authors compare within-dsh arms only, not dsh vs Claude Code | ✅ |

### 2.2 The foundation: Cordis and "spatiotemporal composability"

**Paper:** *A Programming Paradigm for Spatiotemporal Composability*, by Yifan Shi, Wei Zhang and Tianyi Cui (Peking University and DeepSeek-AI), arXiv 2608.25512, 92 pages. ✅ (read the abstract, the introduction and the motivation)

- **Two dimensions of dynamic composability:**
  - **temporal**: completely reverting a component's side effects when it's removed
  - **spatial**: declaring inter-component dependencies and managing them reactively
- **Mechanisms:**
  - *revertible effects*: every context transformation carries an inverse the runtime holds
  - *reactive coeffects*: each context change is classified against a component's dependency spec as activating, deactivating or neutral
- These are unified into a single context type (the "context paradigm"), with a calculus of dynamic composition and a metatheory lifting the guarantees from one component to a whole system.
- **The motivating use case is self-evolving agent harnesses.** The authors say a future harness "may generate and deploy modifications to its own components while continuously serving requests". Without temporal composability every self-modification forces a full restart, and "a faulty self-modification can disable the very process needed to recover".
- **The coarse-grained workaround they argue against:** OS processes provide temporal composability and container orchestrators provide spatial composability, but only at process or service granularity. Restarts discard accumulated state (caches, connections, partial computations).

**Why this matters for the book.** It is the first formal, runtime-level answer to Chapter 4.5's safety problem: how a self-modifying system can add, remove and replace parts of itself without restarting, and undo them cleanly. It belongs in Part IV as a deep dive and in a new dsh chapter.

**Cordis in five ideas** (from `docs/cordis-primer.md`, ✅):
1. A plugin is an object implementing a Service (a function with `inject`/`apply(ctx)`, or a `Service` subclass).
2. A context is a repository of services, keyed as `ctx.tools`, `ctx.llm`, `ctx.sessions`, and so on.
3. Dependencies are declared with `inject`. Load order comes from service requirements, not manual sequencing.
4. Typed events have explicit dispatch modes, which are part of each event's public contract:

   | Mode | Behavior |
   |---|---|
   | `emit` | observe |
   | `waterfall` | wrap: around-middleware that must call `next()` |
   | `parallel` | fan out |
   | `serial` | ordered, awaited |
   | `bail` | stop at the first value |

5. **Registrations are reversible effects.** Prompt sections, tool schemas, adapters and listeners go through `ctx.effect()`/`ctx.on()`, so unload and reload unwind them predictably.

### 2.3 Architecture: "There is no privileged core to patch"

From `docs/architecture.md` (✅):

- "Every part of the product is a plugin, including the model adapter, the tool registry, the session log, and the agent loop itself, so each is replaceable from configuration."
- **Profiles and bundles.**
  - A running `dsh` is a plugin tree composed at boot from ordered layers.
  - Shipped profiles: `web`, `headless`, `sdk`, `sdk-minimal`, `acp`.
  - Bundles are distribution units of Cordis config rows plus code.
  - `dsh-base` is the shared first layer: model adapters, tools, persistence, sandbox and approval policy, settings, credentials, telemetry.
  - Layer order: profile bundles → profile `cordis.patch.yml` → home patch → `--patch` overlays. `dsh --profile web --dump-config` prints the effective tree, and "any row it prints can be replaced by a patch of your own."
- **Core packages:**

  | Package | Owns |
  |---|---|
  | `core/session` | The append-only `SessionEvent` log |
  | `core/system-prompt` | Prompt sections and tool schemas |
  | `core/tools` | Scoped tool registry and guarded execution pipeline |
  | `core/agent` | The `Agent` interface |
  | `core/agent-loop` | The default driver |
  | `core/scope` | Per-agent scoping |
  | `llm/llm` | The message and stream vocabulary, and the adapter seam |

- **Three event domains:**
  - *session events* are durable facts
  - *agent events* (`agent/*`) intercept work in flight
  - *capability events* (`fs/*`, `tools/*`, `telemetry/*`) attach policy without importing the loop
- **Turn flow** (verbatim structure, abbreviated):

  ```text
  turn/start → claim input → assemble prompt sections + tool schemas
    → agent/pre-step (waterfall: may reject or rewrite input)
    → step/start → agent/request → prepareCall
    → derive and freeze model history from the log
    → llm/stream → assistant/message | assistant/attempt
    → tool/call* → tools/pre-execute → tools/execute → tools/post-execute → tool/result*
    → step/end … → agent/turn-stopping → turn/end
  ```

- **Vocabulary worth adopting** (glossary, ✅):

  | Term | Meaning |
  |---|---|
  | **step** | One model request plus its tool executions |
  | **turn** | One drain of admitted input (zero or more steps) |
  | **round** | An outer policy iteration, such as a goal round or a Ralph attempt |
  | **exchange** | Turns from one human-input turn to the next |

  The book uses "turn" loosely. This four-level hierarchy is sharper.

### 2.4 Design laws stated in the repository

From `AGENTS.md` and `architecture.md` (✅). These are the most teachable part of dsh:

| Law | Text / meaning | Book link |
|---|---|---|
| **Model-visible ⟺ logged** | "anything that reaches a model request must be reconstructable from the session log; a new model-visible input requires a session event." `deriveMessages()` projects model history from the log | 1.8 (observability), 5.3 (token-faithful capture) |
| **Plugins, not loop changes** | "new behavior goes on documented extension points; changing `agent-loop` requires updating docs/architecture.md" | 2.x (extension surface), 4.1 (immutable core) |
| **Registrations are effects** | every contribution has a disposer; unload unwinds it | 4.5 (revert), new Cordis material |
| **Capability seam = three roles** | Service Definition, Service Provider, Consumer: "complete, never one role" | 1.5/1.6 design |
| **No hardcoded tunables** | deployment-varying choices are validated `Config` fields, never `DEFAULT_*` constants | 4.1 (harness as files: tunables are the evolvable surface) |
| **Misconfiguration fails loud** | at load, or the earliest resolvable point; "never silently skip a missing referent" | 1.7 |
| **Explicit > implicit at boundaries** | defaulting is an explicit `resolve(request): Spec` step | lab design |
| **Tests describe behavior** | every non-trivial model- or user-visible change updates a keyless recorded-session snapshot (replay tests) | 3.6, 1.8 replay |

**Cache-aware prompt design (✅, architecture.md).**

- The system prompt is not a fixed header. It "travels only as `system/message` history".
- On capable routes, non-empty prompt updates are *appended after cached history* rather than rewriting the head, which keeps the KV-cache prefix stable.
- Incapable routes and new request series consolidate the prompt at the first system node.

This is the same pressure the Manus post describes (§12), solved in the protocol. A third-party site claims a "99.93% KV cache hit" for dsh 🟡 (unverified, do not use).

### 2.5 Subsystems (each is an optional seam, not part of the loop's spine)

Read from `docs/subsystems/*.md` (✅ unless marked):

| Subsystem | What it does | Notable design choice |
|---|---|---|
| **Compaction** (`ctx.compaction`) | Summarizes a surface range and replaces it with a `user/message` carrying `surfaceOp: replace` | A durable **lock bracket**: `compaction/start` first, then summary, then replacement, then `compaction/end` last. A crash leaves a detectable orphaned lock, not a false "finished". Triggers are `pressure` or `context-overflow`. An optional tool-result pruner runs first; tool-call/result pairing is preserved at region boundaries. Image offload is a separate projection |
| **PTC runtime** (`ctx.ptcRuntime`) | "Programmatic tool calling": runs a model-written program against host bindings (`tools.*`) | Typed results (errors are a field, never a rejection); lossless-JSON bindings; optional per-owner REPL state; sandbox facts reported separately ("a successful program does not by itself prove that every requested restriction was enforced"). Shipped provider: sandboxed Node, plus an experimental Python one |
| **Plan mode** (`ctx.planMode`) | Adds a guidance prompt section, the `exit_plan_mode` tool and `/plan` | "Plan mode is **soft guidance**". Sandbox and approval enforce restrictions independently and never read plan state. Mode changes are logged events, and the model gets a notice only when its context actually changed |
| **Goals** (`ctx.goals`) | A durable same-session objective with phases `active`/`paused`/`blocked`/`complete`, a revision counter and a `maxGoalRounds` cap | `blocked` carries a policy code plus explanation. Activation (whether another round may start) is process-local and **deliberately not persisted**, so resume and fork don't auto-continue |
| **Ralph** (experimental bundle) | "Run explicitly requested repeated work with fresh agents" | Each Ralph round is a *fresh* child session with no conversation seed. The shared workspace plus a bounded structured **Ralph handoff** (status, summary, evidence, next steps, blockers) carries continuity. Ships switched off |
| **Workflow** (`ctx.workflowEngine`) | Runs a model-written JS orchestration script with `agent()`, `parallel()`, `pipeline()`, `phase()`, `log()` | For "an audit across many files, a migration, multi-angle research". The README says to prefer a plain subagent for one or two delegations |
| **Subagents** | Unified activation API over local children (spawn, fork) and **external executions: Codex, Claude Code, ACP, DSH SDK** | External agents are one-shot execution handles (no follow-ups); the parent catalog tracks lineage and depth |
| **Agent Teams** (experimental) | Roster, inbox messaging, and a shared **task DAG** with compare-and-set revisions, acyclic `blockedBy` edges, and `writeScopes` as *advisory* path prefixes (not locks) | Compare with Chapter 2.5's leases and fencing |
| **Sandbox** (`ctx.sandbox`) | File-effect policy: `read-only` / `workspace-write` / `danger-full-access` via bwrap/Landlock, Seatbelt, or a Windows ACL restricted token; SSH backend | **Enforcement is a reported fact**: `full` vs `partial` (e.g., older Landlock ABIs). Network is out of scope for this vocabulary |
| **Permission presets** | Bundle sandbox mode and approval policy into named presets | Experimental **Auto review**: before each tool call, the current model assesses the action; allowed calls run with full access, denied calls ask the user. README warns it "can allow unsafe actions, deny useful work, and spend additional tokens" |
| **Guards** | `repeat-tool-reminder` (identical repeated call → reminder) and `timeout-policy` | Shipped on by default: the loop-hygiene patterns from Chapter 3.4 as plugins |
| **Spill** | Stores oversized tool output and returns an opaque locator plus retrieval hint | Local backend writes 0700/0600 files with exclusive open "so a planted symlink cannot redirect it" |
| **Deliverables** | The `present` tool (model-declared outputs) plus git-snapshot diffs of what the turn changed | Hands the user an auditable "what changed" per turn |
| **Extensions** | The agent can define, run and query versioned Cordis packages at runtime | *Runtime self-modification* behind approval: Part IV's self-editing harness in shipped form |
| **Hooks bridge** | Runs existing Claude Code `hooks.json` (and Codex hooks) | Interoperability with the ecosystem the book teaches |
| **Claude Code mods bridge** | Runs Claude Code mods as dsh plugins | Alpha |
| **DeepSeek wire extensions** | Harness headers and additive JSON body fields sent to the official API | "outside `messages`, system prompts, and tool schemas, so they do not add model-input tokens or alter the model-visible prefix" |

Tool catalog (✅ `docs/tool-catalog.md`):

- **Files:** `read`, `write`, `edit`, `str_replace_editor`, `glob`, `grep`
- **Execution:** `bash`/`pwsh`, terminal tools (persistent PTYs), `job_*` (background jobs), `run_code` (PTC), `lsp`
- **Web:** `web_search`, `web_fetch`, Stagehand browser tools
- **Coordination:** `subagent`, `workflow`, `ralph`, team tools (`spawn_teammate`, `team_task_*`, `send_message`, `wait_agent`)
- **Planning and scheduling:** `todo_write`, `create_goal`/`update_goal`, `schedule_*`, `exit_plan_mode`
- **Interaction and output:** `ask_user_question`, `present`
- **Introspection:** session search/trace tools (the agent can search its own logs), `cordis_inspect_*`, `plugin_manager`/`plugin_market`
- **Workspace:** `create_worktree`, `working_directory`

### 2.6 What a comparison with Claude Code shows

| Axis | Claude Code (book chapters 0.2, 2.x) | dsh |
|---|---|---|
| Extension model | Hooks, skills, subagents, plugins, MCP, around a product core | Everything, loop included, is a plugin; profiles are compositions |
| Plan mode | A product mode | Soft guidance; enforcement is separate (sandbox, approval) |
| Long tasks | Compaction, Stop hooks, agent SDK | Goals (same session, bounded rounds) vs Ralph (fresh agents plus bounded handoff) vs schedules |
| Subagents | Local subagents | Local *and* external (it can delegate a turn to Claude Code or Codex) |
| Self-modification | Not a product feature | `extensions` package: runtime-defined plugins, approval-gated |
| Observability | Transcripts | Model-visible ⟺ logged; session-search tools for the agent itself; deliverables diff |

### 2.7 Candidate labs from dsh

1. **Read the tree.**
   - Run `dsh --profile headless --dump-config`.
   - Map every row to the book's ETCLOVG dimensions (0.1/0.2).
   - Find the row you'd patch to change compaction thresholds.
2. **Write a seam.**
   - Implement a toy `ctx.spillStore` provider (S3 or SQLite).
   - Verify unload unwinds its registrations (temporal composability in practice).
3. **Goal vs Ralph experiment.**
   - Run the same long task as a same-session goal (bounded rounds) and as Ralph fresh-agent rounds.
   - Measure cold-start cost (3.1) and success.
4. **Auto-review audit.**
   - Feed the experimental Auto review a red-team suite of dangerous calls (3.7).
   - Measure the false-allow and false-deny rates.

### 2.8 Architecture deep analysis (companion file)

The full analysis is in **[DeepSeekHarness-Architecture.md](DeepSeekHarness-Architecture.md)**. It is grounded in 108 of DeepSeek's 1,266 design notes (Problem / Decision / Alternatives / Consequences) and contains:

- every layer and major part
- how each part is designed, and why
- the alternatives DeepSeek rejected, and the costs they accepted
- a chapter-by-chapter map of Book Parts 0–V onto dsh

Headlines:

- **Six forces shape the design:**
  1. A replayable trace was the founding requirement.
  2. "Everything is a plugin."
  3. Provider prefix-cache economics.
  4. The harness serves the model team (route capabilities, session-log upload on by default).
  5. Self-evolving harnesses (Cordis).
  6. Many products and ecosystems from one codebase.
- **Five principles answer those forces:**
  1. Log-first (model-visible ⟺ logged, byte-exact request reconstruction).
  2. Microkernel plus three-role seams.
  3. One owner per fact.
  4. Explicit and fail-loud.
  5. Honest guarantees.
- **Strongest Book resemblances:**
  - 1.8: the trace *is* the state.
  - 1.4: compaction as a logged surface replacement with a lock bracket.
  - 1.3: assembly as a pure fold.
  - 1.6: TOCTOU handled inside the provider.
  - 2.4/2.5: spawn vs fork; locks rejected for compare-and-set.
  - 3.1/3.4: goals vs Ralph.
  - 4.5: reversible effects.
  - 5.3: capture by design, but no token IDs on the harness side.
- **Main gaps against the Book:**
  - No network or egress control.
  - No Modify policy outcome yet.
  - Verification is the thinnest ETCLOVG dimension.
  - Evals are engineering-grade, not statistical.

---

## 3. DeepSeek's model side: how the models are shaped for harnesses

This is the part of "DeepSeek harness" a training-oriented reader cares about. Both reports were read in full text (✅).

### 3.1 DeepSeek-V3.2 (arXiv 2512.02556, Dec 2025)

**Thinking context management (§3.2.1).**
- Discarding reasoning when the second message round arrives, as R1 did, wastes tokens because the model re-reasons.
- So V3.2 discards historical reasoning **only when a new user message arrives**; tool outputs alone keep reasoning in context.
- Caveat stated by DeepSeek: frameworks that simulate tool interactions *via user messages* (named examples: Roo Code, Terminus) "may not fully benefit". **A harness design choice changes how the model reasons.**

**Agent RL data (Table 1):**

| Agent | Tasks | Environment | Prompts |
|---|---|---|---|
| Code agent | 24,667 | real | extracted |
| Search agent | 50,275 | real | synthesized |
| General agent | 4,417 | synthesized | synthesized |
| Code interpreter | 5,908 | real | extracted |

**Environment synthesis.** An automatic environment-synthesis agent built **1,827** task-oriented environments that are "hard to solve but easy to verify":
1. Data is gathered into a sandbox database.
2. Task-specific tools are synthesized as functions.
3. The task, its solution and its verifier are proposed in Python. The solution may only call tools, so the task can only be solved through tools.
4. Only instances with non-zero pass@100 are kept.

This is the same oracle/verifier idea as book Chapter 5.4, at industrial scale.

**Code environments.**
- Mined from millions of GitHub issue/PR pairs.
- An environment-setup agent builds them.
- "Valid" means the gold patch gives non-zero fail-to-pass tests and zero pass-to-fail tests.

**Search agent context management (§4.4).** Three strategies kick in when token usage exceeds 80% of the window:
1. **Summary**: summarize the overflowed trajectory and re-initiate.
2. **Discard-75%**: drop the first 75% of tool-call history.
3. **Discard-all**: reset by discarding all previous tool history.

Results on BrowseComp:
- Summary extended rollouts to an average of 364 steps and reached up to 60.2.
- **Discard-all scored 67.6, comparable to parallel scaling with far fewer steps.**
- Lesson: "test-time compute can be scaled either serially through context management or in parallel."

### 3.2 DeepSeek-V4 (arXiv 2606.19348, preview)

**Models.**
- V4-Pro: 1.6T total parameters (49B activated).
- V4-Flash: 284B total (13B activated).
- Both have 1M-token context.
- At 1M context, V4-Pro needs 27% of the single-token FLOPs and 10% of the KV cache of V3.2.

**Tool-call schema (Table 4).**
- A new XML-based format introduced by a special `<|DSML|tool_calls>` token.
- "the XML format effectively mitigates escaping failures and reduces tool-call errors."
- The tool-call *wire format* is itself a harness/model co-design decision.

**Interleaved thinking (§5.1.1).**
- In **tool-calling scenarios** V4 "retain[s] the complete reasoning history across all rounds, including across user message boundaries" (V3.2 dropped it at each new user turn).
- In plain conversation, old reasoning is still discarded.
- The same caveat applies: harnesses that simulate tools via user messages (Terminus) don't trigger this path. "We continue to recommend non-think models for such architectures."

**DSec sandbox platform (§5.2.5):**
- **Components:** three Rust components (Apiserver, Edge, Watcher) on the 3FS distributed filesystem. One cluster manages "hundreds of thousands of concurrent sandbox instances".
- **One SDK (`libdsec`), four substrates:**
  - Function Call: a pre-warmed container pool
  - Container: Docker-compatible, with EROFS on-demand loading
  - microVM: Firecracker
  - fullVM: QEMU

  "switching between them requires only a parameter change."
- **Fast startup:** layered, on-demand image loading (EROFS lower layers on 3FS; overlaybd for microVMs), plus chainable snapshots for millisecond-scale resumption.
- **Trajectory log:** a globally ordered log of every command and result per sandbox. It serves three purposes:
  1. *client fast-forwarding* after preemption: cached results are replayed, which also avoids re-running non-idempotent operations
  2. provenance
  3. deterministic replay

  This directly extends book Chapters 5.2/5.3: the rollout infrastructure *is* a harness concern.

**Evaluation harness (§5.3.1).**
- Code-agent benchmarks run in "an internally developed evaluation framework" with "a minimal set of tools — a bash tool and a file-edit tool", 500 max steps, and 512K max context.
- Search agents use "an in-house harness with websearch and Python tool".
- BrowseComp reuses V3.2's **discard-all** context management.
- V4-Pro scores about 72.0 on the Terminal-Bench 2.0 *Verified* subset. DeepSeek acknowledges environment issues in the original TB2.

**Real-world agent evaluation.**
- About 200 internal R&D coding tasks from 50+ engineers, filtered to 30 evaluation tasks.
- A survey of 85 internal users on V4-Pro as the default coding model: 52% yes, 39% leaning yes, fewer than 9% no.
- Reported weaknesses: "trivial mistakes, misinterpretation of vague prompts, and occasional over-thinking".

**Search in the product.** Non-think mode uses RAG; thinking mode uses **agentic search** under a "thinking budget". Agentic search was "only marginally more expensive" than RAG.

**Later releases** 🟡:
- V4-Flash-0731 (31 Jul 2026)
- V4-Pro-0813 GA (13 Aug 2026), with native OpenAI Responses API support "for Codex integration"
- V4.1-Flash (10 Sep 2026)
- Vendor-reported benchmark numbers vary by source

### 3.3 What to teach from DeepSeek (book material)

- **A model vendor shipping its own harness changes the eval story.** DeepSeek evaluates in a *minimal* harness (bash + edit), recommends non-think models for user-message-simulated tools, and ships a *maximal* product harness (dsh). This is the Part V train–deploy mismatch from the vendor's side.
- **The wire format is part of the harness.** Examples: DSML XML tool calls, reasoning-retention rules, wire extensions that stay outside the model-visible prefix.
- **Serial test-time scaling through context management.** Discard-all vs Summary vs Discard-75% is a clean, reproducible lab (Chapter 1.4 + 3.1).

---

## 4. Pi

### 4.1 Identity

| Fact | Detail | Conf. |
|---|---|---|
| Creator | Mario Zechner (libGDX author). Introduced in his post "What I learned building an opinionated and minimal coding agent" (30 Nov 2025) | ✅ blog |
| Now | `earendil-works/pi`, maintained by Earendil (co-founded by Armin Ronacher). Earendil acquired the project; Zechner leads technical direction | ✅ README / 🟡 ownership details |
| 1.0 | Released 1 Oct 2026, with experimental **Pi Durable** | 🟡 (news) |
| Packages | `pi-ai` (unified LLM API), `pi-agent-core` (loop), `pi-tui` (differential-render TUI), `pi-coding-agent` (CLI), plus `chord`, `pi-durable`, `codemode`, `mcp`, `telemetry`, `evals`, `env` | ✅ README + GitHub API |
| Used inside | OpenClaw embeds Pi ("See OpenClaw for a real-world integration") | ✅ README |

### 4.2 Design (from the 2025 post, ✅)

- **"If I don't need it, it won't be built."**
- **Four tools:** `read` (default 2,000 lines, offset/limit, images), `write`, `edit` (exact replace), `bash`. Grep, find and ls exist but are off by default.
- **System prompt plus tool definitions "below 1000 tokens"**, plus AGENTS.md files. Zechner contrasts this with the ~10k tokens he cites for other harnesses and argues that frontier models are already RL-trained to understand coding agents.
- **What he deliberately left out, and why:**

  | Left out | Why / what instead |
  |---|---|
  | MCP | Playwright MCP is 21 tools, ~13.7k tokens; Chrome DevTools MCP is 26 tools, ~18k tokens, i.e. 7–9% of context up front. He prefers CLI tools with READMEs read on demand (progressive disclosure) |
  | Todos | Extra state the model must track |
  | Plan mode | Plans live in files such as PLAN.md |
  | Background bash | tmux instead, for observability |
  | Sub-agents | "black boxes" with poor context transfer. Pi may spawn itself via bash, visibly. He calls parallel sub-agents for feature work "an anti-pattern" |
  | Permission prompts | "YOLO": safety measures elsewhere are "mostly security theater"; use containers |

- **Cross-provider context handoff mid-session.** Anthropic thinking becomes `<thinking>` text for other providers, which he admits is imperfect.
- **Benchmark.** Pi with Claude Opus 4.5 was placed on the Terminal-Bench 2.0 leaderboard (5 trials per task). He also notes Terminus 2, a minimal tmux-only agent, "holding its own".

### 4.3 Pi 1.0 and beyond

From the README and package READMEs (✅ unless noted):

- **Permissions:** "Pi does not include a built-in permission system." Three containerization patterns:
  - Gondolin micro-VM extension
  - plain Docker
  - OpenShell policy sandbox
- **Codemode** (`pi-codemode`):
  - Model-written JavaScript runs in a QuickJS VM compiled to WebAssembly, and its only capability is calling injected tools.
  - "Nested tool calls never enter the LLM context; only the script's output and return value do."
  - Runs on Node/Bun (worker threads) or as a Cloudflare Durable Object.
  - 1.0 adds native MCP *through* Codemode, which reconciles the "no MCP" stance via code mode 🟡.
- **Chord:** a typed host runtime for hot-reloadable objects across processes. Objects are state plus code at an address. References survive reloads. "Work in flight finishes on the code it started with, state is kept, and incompatible changes migrate at a safe point." *This is the same composability problem Cordis formalizes.*
- **Pi Durable** (experimental): "Conversations, model turns, tool calls, and your own state are committed to storage before anything is shown. If the process dies mid-turn, reopening the storage picks the work up where it stopped."
  - Its model: Harness, Conversation, Entry (immutable), Commit (atomic), Document (typed JSON state), Task (a durable state machine checkpointed at every step).
  - **Reset/handoff:** the model sees entries from the newest reset onward, and older entries stay in storage.
  - **Compaction:**
    - Appends a `pi.compaction` entry and keeps older entries.
    - Runs concurrently and is placed at a turn boundary.
    - Retries once on a provider context-too-long error.
    - Stale summaries are detected and settled as `stale`.
  - **Child tasks:** `allSettled`/`failFast` waiting, and **bottom-up abort** ("each task undoes its own effects").
  - **Task graph view:** a single live view of all tasks.
  - **Multiple clients** can watch and steer one conversation. Partial output is committed at most every 100 ms, so a crash loses at most that window.
- **Supply-chain stance:** exact-pinned direct dependencies, installs without lifecycle scripts, new contributors' PRs auto-closed by default (reviewed daily).
- **Reported adoption** 🟡: 64k–80k+ GitHub stars, 1.3M npm downloads per week (inflated by CI and SDK use), 2,000+ third-party extensions by May 2026.
- **Training evidence** (✅ Polar, arXiv 2605.24220): GRPO on Qwen3.5-4B improved SWE-bench Verified by **+6.2 in the Pi harness**, vs +22.6 in Codex, +4.8 in Claude Code and +0.6 in Qwen Code. Harnesses differ in learnability (book 5.2/5.3).

---

## 5. Hermes Agent

### 5.1 Identity

| Fact | Detail | Conf. |
|---|---|---|
| Builder | Nous Research. MIT. "The self-improving AI agent", "the only agent with a built-in learning loop" (their claim) | ✅ README |
| Launch | Feb 2026 | 🟡 |
| Runtime | Python: `run_agent.py` (AIAgent), the loop in `agent/conversation_loop.py`, SQLite session DB with FTS5 search, about 25,000 tests | ✅ architecture doc |
| Entry points | CLI, a messaging gateway (Telegram, Discord, Slack, WhatsApp, Signal, Email and ~25 platform plugins), ACP (IDEs), API server, Python library, **batch runner for trajectory generation** | ✅ |
| Terminal backends | local, Docker, SSH, Modal, Daytona, Singularity | ✅ |
| Interop | `hermes claw migrate` imports OpenClaw's SOUL.md, MEMORY.md/USER.md, skills, allowlists and keys | ✅ README |

### 5.2 The learning loop: how "self-improving" is actually built (✅ docs)

1. **Bounded memory.**
   - Two files, `MEMORY.md` (agent notes) and `USER.md` (user profile), are injected **as a frozen snapshot at session start** with a usage header (e.g., "67% — 1,474/2,200 chars").
   - The agent edits them via a `memory` tool.
   - **There is no auto-compaction.** A write that would exceed the limit errors, and the agent must consolidate *in the same turn*.
   - Warning in the docs: "Don't point two agent processes at the same Hermes home directory", because concurrent writers compound memory nobody authored.
2. **Skills as procedural memory.**
   - `skill_manage` creates, updates and deletes skills.
   - The system prompt asks the agent to record a skill after it works out a multi-step workflow, after it hits dead ends and finds the working path, or after the user corrects it. The skill should capture "**lessons, not logs**".
   - Progressive disclosure: `skills_list` (~3k tokens) → `skill_view(name)` → `skill_view(name, path)`.
   - Compatible with the agentskills.io standard.
3. **Background review and a curator.**
   - After a session, a background review can suggest or stage skill changes.
   - A curator pass consolidates skills.
   - An optional **write-approval gate** requires human review before agent-written skills land.
4. **Cache preservation.** The skill list lives in the system prompt, "which stays fixed so the provider's prompt cache keeps working". When skills change mid-conversation, the *next user message* carries a one-time note naming them, and the system prompt picks up the change at the next compaction. This is the same cache-stability move as dsh (§2.4) and Manus (§12).

### 5.3 Security model (✅ docs)

Eight layers:
1. user authorization (allowlists, DM pairing)
2. dangerous-command approval (`smart`/`manual`/`off`, with separate `cron_mode`, `single_query_mode` and `unattended_mode` defaults of `deny`)
3. file-write denylist and optional sandbox
4. container isolation
5. MCP credential filtering
6. context-file prompt-injection scanning
7. cross-session isolation
8. working-directory input sanitization

`--yolo` bypasses approvals for a session. OpenClaw's "Why OpenClaw" page contrasts its own approach with Hermes's stated position, quoting Hermes's policy: "The only security boundary against an adversarial LLM is the operating system" ✅ (as quoted by OpenClaw).

### 5.4 Measured

**Harness-Bench (arXiv 2605.27922, ✅ in the book's notes).** Hermes averaged **71.2** across eight backends (2nd of six configurable harnesses) but used the most tokens (139.7K) and turns (22.6) per task. Self-improvement claims such as "15–30% after 5 cycles" are 🟡 and unverified.

**SEA-Eval** (book 3.1) included Hermes among sequentially evaluated agents.

**Book link.** Hermes is the cleanest shipped example of Part IV ideas in a consumer product:
- an anti-pattern ledger becomes skills (3.3)
- the evolution loop becomes background review plus the curator
- immutable core and human gates become the write-approval gate (4.5)

It is also a cautionary example: the *learning* happens in text files the agent itself edits, with optional human gates.

---

## 6. OpenClaw and the "claw" family

### 6.1 OpenClaw (✅ README and "Why OpenClaw")

- **Positioning:**
  - An open-source personal assistant on your own hardware, reachable through 20+ chat channels plus native apps.
  - Stewarded by the OpenClaw Foundation (501(c)(3)), MIT.
  - "no paid tier, hosted service, or token"; "There is no enterprise edition."
- **Architecture thesis:** "trusted gateway, untrusted execution, policy enforced by code", and "The architecture decides what it _can_ do long before any policy decides what it _may_."
  - **Gateway:** the trusted local control plane for sessions, tools, events and channels.
  - **Agent runtimes are plugins:** the built-in OpenClaw loop (built on Pi ✅ per Pi's README; 🟡 per third-party deep dives "wraps, doesn't fork"), plus Codex, GitHub Copilot SDK and Claude Code plugins. OpenClaw keeps ownership of channels, sessions, policy and state. **The harness itself is a swappable plugin of a larger system**, as in dsh's external subagents.
  - **Execution targets:** sandboxes (`openshell` or `docker`), nodes, disposable cloud workers.
  - **ClawHub:** a skills and plugin registry with scan verdicts shown at install.
  - Memories are attributable and purgeable.
- **Honest defaults:**
  - Sandboxing and exec approvals are **off by default**, because the default is a trusted single-operator assistant.
  - "One gateway is one trust domain." Mutually untrusted tenants need separate gateways.
  - Native plugins run in-process, unsandboxed.
  - Egress allowlists cover only cooperating traffic.
- **Third-party descriptions** 🟡:
  - runs serialized per session "lane"
  - bootstrap files AGENTS.md, SOUL.md, TOOLS.md, USER.md
  - JSONL transcripts
  - a **heartbeat** (periodic check-in, reportedly every 30 min, "don't disturb if nothing's happening") plus cron for durable jobs

### 6.2 The lightweight variants

| Project | Language | Claimed footprint | Notes | Conf. |
|---|---|---|---|---|
| **nanobot** (HKUDS, Univ. of Hong Kong) | Python | ~3.5–4k LOC core | Small readable core, MCP, memory consolidation via `/dream`, WebUI and TUI, gateway | ✅ README (features) / 🟡 LOC |
| **ZeroClaw** | Rust | 3.4–6.6 MB binary, <5 MB RAM | Security and hardware focus | 🟡 |
| **NullClaw** | Zig | 678 KB static binary, ~1 MB RAM, <2 ms boot | Early stage | 🟡 |
| **PicoClaw** | Go | <10 MB RAM | | 🟡 |
| **Moltis** | Rust ⚪ | | In Harness-Bench | ⚪ |

**Harness-Bench (✅)**: six harnesses × eight backends, scores averaged over backends.

| Harness | Score | Tokens / task | Turns |
|---|---|---|---|
| NanoBot | **76.2** | 68.7K | 7.3 |
| Hermes | 71.2 | 139.7K | 22.6 |
| Moltis | 68.8 | 134.9K | 8.0 |
| NullClaw | 64.4 | 175.1K | 12.1 |
| ZeroClaw | 61.4 | 133.2K | 8.6 |
| OpenClaw | 52.4 | 82.1K | 5.0 |
| *Codex (reference)* | *80.4* | *86.1K* | *5.0* |

The **23.8-point** spread across harnesses on the same backends is the book's core claim, measured on this exact family. The smallest codebase scored highest, which is the minimalism argument again (Pi, mini-SWE-agent, Terminus 2).

---

## 7. The rest of the 2026 field: a comparison

All rows are short and marked by confidence. These are candidates for a "field guide" chapter.

| Harness | Who | Design signature | Conf. |
|---|---|---|---|
| **Claude Code** | Anthropic | The book's reference (Parts I–III): hooks, skills, subagents, plugins, MCP, agent teams, Agent SDK; mods (2026) | ✅ book chapters |
| **Codex CLI** | OpenAI | Rust CLI; OS sandboxing; AGENTS.md. "Unrolling the Codex agent loop" (Michael Bolin, 23 Jan 2026) on the loop, prompt caching and `/responses/compact` compaction with encrypted state; a goal lifecycle (create, pause, resume, clear) | ✅ post exists (full text blocked: 403) / 🟡 details |
| **Gemini CLI → Antigravity CLI** | Google | Open-source TS CLI. Replaced by Antigravity CLI for unpaid users on **18 Jun 2026**; "not optimized for" newest Gemini models | ✅ README |
| **Kimi CLI → Kimi Code CLI** | Moonshot | Python Kimi CLI **archived**, replaced by Kimi Code CLI | ✅ README |
| **OpenCode** | anomalyco (formerly sst) | Open-source TS client/server coding agent, multi-provider; DeepSeek reportedly supports it officially | ✅ README (identity) / 🟡 |
| **goose** | Block → `aaif-goose` org | Rust, Apache-2.0; desktop, CLI and API; "not just for code"; 15+ providers. The org name suggests the Agentic AI Foundation | ✅ README / ⚪ AAIF governance |
| **mini-SWE-agent v2** | SWE-agent team | "~100 lines of python for the agent class"; bash-only, linear history. Claims to beat Claude Code and Codex on DeepSWE; powers Ramp's SWE-Bench | ✅ README (claims are theirs) |
| **Terminus 2** | Terminal-Bench team | Single tmux tool, the neutral scaffold | ✅ book 4.7 |
| **ToFu** | NiuTrans | "White-box, token-efficient agent harness for researchers"; embeddable kernel (arXiv 2607.11423) | ✅ abstract |
| **DeepSeek-TUI / Deep Code** | community | Terminal agents for V4, listed in `deepseek-ai/awesome-deepseek-agent` | 🟡 |
| **ForgeCode, Droid, Amp, Capy, Mux** | various | TB2 leaderboard entries (book 4.4); Amp's handoff-over-compaction (book 3.1) | ✅ book |

**Convergent patterns across the field** (synthesis, see §12):
- AGENTS.md-style context files
- skills with progressive disclosure
- code mode for tool composition (dsh PTC, Pi Codemode, Anthropic's code execution with MCP in book 2.6)
- cache-stable prompts
- durable session logs
- sandbox *or* explicit "no sandbox, use containers"
- harness-as-plugin (OpenClaw, dsh external subagents)

---

## 8. 2025–2026 research the book doesn't cover yet

Grouped by theme. ✅ means at least the abstract and key sections were read from arXiv full text this session.

### 8.1 Surveys and framings

| Paper | Gist | Conf. |
|---|---|---|
| *From Question Answering to Task Completion: A Survey on Agent System and Harness Design* (arXiv 2606.20683, Jun 2026) | Model–harness lens. Six coupled runtime responsibilities: **observation, context, control, action, state, verification/governance**. Four engineering paradigms: prompt → workflows/context → harness → agent-native training with co-evolution | ✅ abstract |
| *Code as Agent Harness* (arXiv 2605.18747, May 2026, ~49k words) | Code as the harness substrate. Three layers: interface, mechanisms (planning, memory, tool use, feedback control), multi-agent scaling. Open challenges include "regression-free harness improvement" | ✅ abstract |
| *Agent Systems with Harness Engineering: A Systematic Survey* (Tang, …, Wayne Xin Zhao; *Frontiers of Computer Science*, DOI 10.1007/s11704-026-61123-6) + `RUCAIBox/awesome-agent-harness` | Taxonomy: workflows, memory, skill libraries, multi-agent orchestration; joint harness–model optimization | 🟡 (journal page via search) |
| *A Survey on AI Agent Harness* (ResearchGate) | A four-layer "Unified Architectural Taxonomy" | 🟡 |
| *Deep Research: A Survey of Autonomous Research Agents* (arXiv 2508.12752, Aug 2025) | Pipeline: planning → question developing → web exploration → report generation | ✅ abstract |

### 8.2 Measuring what harnesses do

| Paper | Gist | Conf. |
|---|---|---|
| **How Do Agent Harnesses Create Value? Planning Information and Release Control in Stateful LLM Agents** (Zhang, Xu, Chen; CUHK; arXiv 2609.20474, Sep 2026) | τ²-bench Retail and Airline. Prewritten task-specific plans (Fixed) vs **word-count-matched shuffled policy text (Sham)**, which isolates guidance *content*: **+7.17 pp** oracle-verified success (90% CI 1.15–13.36), concentrated in complex tasks. A read-only terminal verifier rejects **61%** of oracle-invalid episodes while withholding **17%** of correct ones, at <1¢ per episode. **Which matters more depends on the liability of a false pass**, and a standalone verifier captures nearly all the false-pass benefit at a fraction of the cost | ✅ abstract |
| **Beyond Final Scores** (Li et al., arXiv 2608.13417, Aug 2026) | 7 frontier models, 36 long-horizon AI-R&D tasks. Agents act "more like engineering optimizers than fully autonomous researchers". **Harnesses mainly affect reliability**: native harnesses gave GPT-5.5 and Kimi-K2.7-Code more run-to-run stability "without materially changing best@3 or model ordering"; experience reuse can help or mislead | ✅ abstract + intro |
| **Prompt-Induced Waste in Coding Agents** (Weinberger, arXiv 2608.01347, preregistered) | Prompt wording changes reasoning and verification without changing the task. Effort helps only on hard tasks. **The value of an efficiency intervention changes when the harness changes**, so prompt × effort × harness are interacting factors. Report cost per successful task | ✅ abstract |

### 8.3 Generating, training and representing harnesses (extends Part IV)

| Paper | Gist | Conf. |
|---|---|---|
| **JIT-Agent** (arXiv 2608.25593, Sep 2026) | A *harness intelligence model* trained to synthesize, repair and evolve task-specific harnesses on the fly under a fixed **four-module protocol: memory, planning, action, capability orchestration** (HarnessFactory, a seed bank of 13 hand-written harnesses). With it, DeepSeek-V4-Flash beats GPT-5.6 on DeepSearchQA (+9.1) and OdysseyBench (+4.3); GLM-5.2 gains up to +20.2. Competitive with OpenCode and Claude Code harnesses | ✅ abstract + method |
| **Ecdysis** (arXiv 2609.11677, Sep 2026) | Failure-driven evolution confuses model limits with harness deficiencies. **Aggregate failure evidence across tasks before promoting a recurring pattern into a harness change**; collaborative failure analysis. +18.56% reasoning accuracy over prior harness evolution, up to 1.84× faster, less model-specific accommodation, better cross-LLM transfer | ✅ abstract |
| **Natural-Language Agent Harnesses** (arXiv 2603.25723) | Harness policy as editable natural-language documents (NLAH), interpreted by an Intelligent Harness Runtime (IHR) into calls, handoffs, state updates, validation gates and artifact contracts. Outcomes comparable to code realizations with much shorter static policies; modules can be ablated | ✅ abstract |
| **Harness²** (arXiv 2610.14224, Oct 2026, Google) | Per-task, test-time harness refinement with **no ground-truth verifier**: Propose two edits (invariant + domain), Probe each against a reference run of the same task, Compose what the behavioral contrast supports; a cross-task **improvement library** (`EXPERIENCE.md` lessons) guides later edits. GLM-5/OpenCode: WorkBuddy-Bench 64.2 → 75.7, LAB 59.6 → 71.4. Details and critique in §8.3.1 | ✅ full text + figures |
| *Cordis* (arXiv 2608.25512) | §2.2: runtime foundations for safely self-modifying harnesses | ✅ |

### 8.3.1 Harness² (Google, October 2026): notes

*Read: arXiv full text (v1, HTML), the project README, and Figures 5–6 rendered from the paper's SVGs on 2026-10-29. Book: deep-dive card and §10 of [Chapter 4.4](Book/4-4-harness-as-optimization.html#testtime).*

**Identity.**
- *Harness²: Recursive Agent Harnessing for an Open World*, arXiv 2610.14224, submitted 9 Oct 2026.
- Authors: Ruiyao Xu, Yanfei Chen, Zhongying CuiZhu, Bhavana Dalvi Mishra, Yifei Ming, Han Yu, Rujun Han, Chen-Yu Lee, Tomas Pfister.
- Affiliations aren't on the arXiv abstract page. Secondary coverage says Northwestern and Google Cloud AI Research 🟡.
- Code: `github.com/google-research/harness2`, Apache-2.0, "not an officially supported Google product." ✅

**Problem.** "Open-world" tasks: unseen when the harness was designed, and no ground-truth verifier to guide edits. The authors argue that recursive self-improvement methods are usually task-specific and generalize poorly.

**Method.** ✅
1. **The harness.** Eight file-mounted components around a frozen executor running in OpenCode or Codex: system prompt, guardrails, memory, skills, tool guidance, scripts, subagents, and a middleware plugin. There are two harnesses: the *execution harness* (runs the task) and the *continual improvement harness* (the library).
2. **Task-level recursion: Propose → Probe → Compose.**
   - **Propose.** A reference run, then the editor proposes an *invariant* edit (planning, tool use, context, delegation) and a *domain* edit.
   - **Probe.** Each candidate runs the same task under matched settings. The editor classifies the contrast with the reference as *mitigates / unchanged / regresses*.
   - **Compose.** Merge what's supported, revise conflicts, adopt one, or keep the current harness. The composed harness produces the submission.
   - **Scaling.** Parallel recursion (k compositions, then a selector picks a deliverable) or sequential (k chained steps).
3. **Harnessing-level recursion.** After each task, reflection updates a library of adopted harnesses, each with an `EXPERIENCE.md` (situation, lessons, evidence). Lessons are kept only when contrasts support them. The next task starts from the base harness but proposes with the library.

**Setup.** ✅
- **Executors:** GLM-5 and Gemini 3.5 Flash. **Editor:** Claude Opus 4.8 by default.
- **WorkBuddy-Bench:** 100 test tasks (Code 40, Web 35, Office 25); deterministic checks plus judge items.
- **JobBench:** 34 test tasks across seven occupations; weighted rubric graded by **Claude Opus 4.8**.
- **LAB:** 100 held-out legal tasks of 1,251; per-criterion LLM judge (Claude Sonnet 4.6); no executable checks.
- **Protocol:** one shuffled stream from an empty library, three runs averaged.
- **Baselines:**
  - ReasoningBank (memory)
  - Meta-Harness, searched *offline* on training splits
  - Harness Scaling (per-task verifier-blind revision, no library; from "Rethinking the Evaluation of Harness Evolution", book 4.7)
  - Best-of-k base (k base runs, same selector, no scores; in the recursion figure)

**Results** (k = 1; "+k5" is the further gain from parallel recursion at k = 5). ✅

| Executor / runtime | WorkBuddy avg | JobBench | LAB partial |
|---|---|---|---|
| GLM-5 / OpenCode | 64.2 → **75.7** (+3.9) | 20.6 → **24.2** (+4.2) | 59.6 → **71.4** (+6.7) |
| GLM-5 / Codex | 64.4 → **75.3** (+3.0) | 23.6 → **24.8** (+3.1) | 58.1 → **65.9** (+4.8) |
| Gemini 3.5 Flash / OpenCode | 72.4 → **77.5** (+3.3) | 31.5 → **36.0** (+3.0) | 79.9 → **81.9** (+2.6) |
| Gemini 3.5 Flash / Codex | 74.5 → **77.5** (+2.9) | 33.9 → **35.3** (+4.2) | 71.6 → **75.6** (+2.9) |

- **Against baselines:** Harness² leads on WorkBuddy and JobBench in all four pairs. On LAB, Meta-Harness wins Gemini/Codex (76.5 vs 75.6).
- **Ablations** (Gemini/OpenCode, k = 1; WorkBuddy, JobBench): no library −3.1 / −1.8, no scoping −2.9 / −3.7, no composition −1.6 / −1.9.
- **Same model as executor and editor** (k = 2): all five models improve, including Claude Opus 5 (+3.3, +5.5, +3.0).
- **Leave-one-out library reuse:** +1.9 WorkBuddy and +1.7 JobBench; labelled an offline analysis.

**Compute** (my approximate readings of the log-scale Figure 6):

| Method | WorkBuddy-Bench: M tokens per task (gain) | JobBench: M tokens per task (gain) |
|---|---|---|
| Base | ~0.3 | ~4.5 |
| Harness², k = 1 | ~2.3 (+5.1) | ~27 (+4.5) |
| Harness², k = 5 | ~12.5 (+8.4) | ~134 (+7.5) |
| Harness Scaling, k = 1 / k = 5 | ~1.0 (+2.9) / ~3.7 (+3.7) | — |
| Meta-Harness | ~20 (+4.0) | ~240 (+4.3) |

Both Harness² points are on the Pareto frontier of the methods plotted.

**Best-of-k** (Figure 5, approximate). Harness² parallel is above best-of-k at every k on WB-code and WB-office. But Harness² at k = 1 (which costs more than 5 base runs) roughly ties best-of-5 on WB-office (79.5 vs ~79.8), and leads it on WB-code (~76.5 vs ~75).

**Critique for the book** (analysis):
1. **Test-time compute on the scored task.** Compare at equal tokens, not equal k. Gains over best-of-k at matched tokens aren't reported directly.
2. **A stronger editor than the executors.** The same-model runs are the control.
3. **The JobBench grader is the default editor model** (Claude Opus 4.8). This is my observation, not the paper's.
4. **Contrast ≠ correctness.** The authors say this. Per-task selection on one or two noisy runs is a per-task winner's curse.
5. **LAB is judge-only.**
6. **Safety of the code.** The README warns that executor network access is unrestricted and Codex runs with its sandbox disabled.

**Where it belongs.**
- **Book 4.4:** added as a "newer shape" section and a deep-dive card.
- **Book 4.7:** it's the natural case study for harness-updating vs harness-benefit and matched budgets.
- **Planned 7.4** (harness generation): pair it with JIT-Agent (trained generator) and Ecdysis (aggregate before promoting).

**Lab idea.** Calibrate the contrastive signal. On tasks *with* a verifier, have an editor classify base-vs-candidate contrasts blind to scores, then measure agreement with the verifier before trusting contrast where no verifier exists.

### 8.4 Deep research, long-running and planning
See §9–§11.

### 8.5 What's already in the book (don't duplicate)

These already have chapters or deep dives:
- AHE, Self-Harness, Meta-Harness, AutoHarness, DGM, HGM, SICA, MOSS, Living-Harness
- HarnessBridge, HarnessMDP, Rethinking, Harness-Bench, Stop Comparing, Interplay
- OpenForge RL, Polar, Harness-1, SEAGym, SEA-Eval, GenEnv, SWE-smith, SWE-Gym
- Added since: Harness² (4.4 deep dive), Cordis and DeepSeek-V3.2/V4 (6.1 deep dives)

---

## 9. Deep research agent harnesses

### 9.1 The core problem

Deep research means many searches, fetches and reads, then a long synthesized report. A **mono-contextual** agent (ReAct appending everything) hits two failures:
- **context suffocation**: the window fills
- **noise contamination**: early irrelevant results and early errors persist

IterResearch/WebResearcher use these exact terms ✅. Every harness below is an answer to this.

### 9.2 The design space

| Strategy | Mechanism | Representative | Evidence | Conf. |
|---|---|---|---|---|
| **Orchestrator–workers** | A lead agent plans, saves the plan to memory, and spawns parallel subagents with their own context windows; subagents condense findings back | Anthropic's research system (Jun 2025; book 2.4) | +90.2% over single-agent Opus 4 on an internal eval. On BrowseComp, token usage alone explained 80% of variance (95% with tool calls and model choice). Costs ~15× chat tokens 🟡. Best for breadth-first queries, poor for tightly interdependent work | ✅ book 2.4 / 🟡 15× |
| **Iterative workspace reconstruction** | Deep research as an MDP: each round's state is *only* the question, an **evolving report**, and the latest tool interaction. Findings are periodically consolidated, then the workspace is rebuilt | **IterResearch** / WebResearcher (Tongyi Lab, Alibaba; arXiv 2509.13309, 2511.07327) | +14.5 pp average over open agents on six benchmarks. **Interaction scaling to 2,048 interactions (3.5% → 42.5%)**. As a *prompting* strategy it improves frontier models by up to 19.2 pp over ReAct. Trained with EAPO (geometric reward discounting) | ✅ |
| **Summarize and restart** | Periodically call a summary tool, then continue from the summary | **ReSum** (arXiv 2509.13313) | +4.5% over ReAct without training; **ReSum-GRPO** (advantage broadcast across segments) +8.2% more; 1K training samples suffice for a 30B agent | ✅ |
| **Discard strategies** | At 80% of the window: Summary / Discard-75% / **Discard-all** | DeepSeek V3.2 (also used for V4 BrowseComp) | Discard-all 67.6 on BrowseComp, comparable to parallel scaling with fewer steps | ✅ |
| **File-system knowledge base** | A *Context Builder* (librarian: browses, writes structured notes, archives raw sources hierarchically) plus a *Report Writer* (section by section, KB as the source of facts) | **FS-Researcher** (USTC + Metastone; arXiv 2602.01566; ACL 2026) | State-of-the-art report quality on DeepResearch Bench and DeepConsult across backbones; quality correlates with Context Builder compute (test-time scaling); file I/O <0.03% of wall-clock | ✅ |
| **Parallel agents + synthesis model** | Several agents research in parallel; a separate synthesis model integrates their reports | Tongyi DeepResearch **Heavy Mode** (arXiv 2510.24701) | 30.5B total / 3.3B active; agentic mid-training plus post-training with fully automatic data synthesis; supports ReAct and IterResearch inference | ✅ abstract / 🟡 Heavy Mode details |
| **Verifier as acceptance function** | Plan → research → write stages, with a verifier agent enforcing grounding, citation fidelity and cross-modal consistency; a visual working memory | **Ptah** (arXiv 2605.29861) | More reliable multimodal reports than baselines; PtahEval adds image- and presentation-level checks | ✅ abstract |
| **Product-level agentic search** | A thinking-mode agentic search within a "thinking budget"; non-think uses RAG | DeepSeek chatbot (V4 report) | Agentic search beats RAG, especially on complex tasks, at marginally higher cost | ✅ |

### 9.3 Training data for research agents

- **Tongyi WebFrontier:** "tool-augmented complexity escalation" synthesis; the data even helps mono-contextual agents ✅.
- **DeepSeek V3.2 search-agent pipeline** ✅:
  1. Long-tail entities are sampled from web corpora.
  2. A question-construction agent explores them with configurable depth and breadth.
  3. Diverse answer agents propose candidates.
  4. A verification agent keeps only samples where the ground truth is correct *and all candidates are verifiably wrong*.
  5. These are augmented with rubric-scored helpfulness data under a generative reward model.

### 9.4 Benchmarks

- **Evidence this session** ✅: BrowseComp, BrowseComp-ZH, HLE with tools, WebWalkerQA, xbench-DeepSearch, FRAMES, GAIA, DeepResearch Bench, DeepConsult, DeepSearchQA.
- **Need verification** ⚪: BrowseComp size, DeepResearch Bench design (100 PhD-level tasks; RACE/FACT scoring).

### 9.5 Lessons for a book chapter

1. **Context management is test-time compute.** Serial scaling (reset, summarize, reconstruct) competes with parallel scaling (subagents, heavy mode), and the trade-off is measurable.
2. **The report is the memory.** IterResearch's evolving report, FS-Researcher's knowledge base, and Anthropic's saved plan are the same idea: externalized, consolidated state (book 3.1–3.3 applied to research).
3. **Separate gathering from writing.** Context Builder and Report Writer, orchestrator and workers, research and writing stages.
4. **Verification is weaker here than in coding** (no unit tests). Hence verifier agents, citation checks and rubric reward models: a direct application of 3.5's evaluator independence.

**Lab idea.** Implement four context strategies (append-all, discard-all, summary, evolving-report) on one search-agent loop. Run them on a 50-question BrowseComp-style set at matched token budgets. Plot accuracy vs steps and tokens (3.6 statistics).

---

## 10. Long-running agent harnesses

### 10.1 What "long-running" demands (synthesis)

- hours to days
- many context windows
- crashes and preemption
- humans checking in
- side effects that must not be repeated

The book already covers:
- 3.1–3.4: shifts, the initializer/coder split, append-only logs, Ralph loops
- 2.5: teams, Cursor and Anthropic's compiler
- 4.8: SEAGym collapse curves

New material extends this in three directions: **durability**, **verified external task state**, and **evaluation of long-horizon research work**.

### 10.2 Durability: commit before show

| System | Mechanism | Conf. |
|---|---|---|
| **Pi Durable** | Every change goes through one line of atomic commits, and "nothing is shown before its commit is stored". Tasks are state machines checkpointed at every step; restart resumes from the last checkpoint. Bottom-up abort lets each task undo its own effects. Multi-client watch and steer. Partial output is committed at most every 100 ms | ✅ README |
| **dsh session log** | Append-only `SessionEvent` log is the source of model context; versioned session formats with forward-only migrations ("never move, overwrite, or delete committed generations"); the compaction lock bracket; recorded-session replay tests | ✅ |
| **DSec trajectory log** | Per-sandbox ordered command log; **client fast-forwarding** on resume replays cached results, which also avoids re-running non-idempotent operations | ✅ V4 report |
| **Codex** | `/responses/compact` with encrypted compacted state; a thread-level goal lifecycle (create, pause, resume, clear); GPT-5.1-Codex-Max reportedly worked >24 h on internal tasks with automatic compaction | 🟡 |
| **Google ADK** | Persistent sessions and webhook-triggered resumption let containers scale to zero during multi-day idle periods | 🟡 (Google Developers Blog via search) |
| **LangGraph checkpointers** | The commonly cited reference design for resumable graph state | ⚪ |
| **Safe checkpoint, fork, restore, merge** | *When Can Agents Safely Checkpoint, Fork, Restore, and Merge? Exact Checking for Execution Edits* (arXiv 2608.22928) | 🟡 (title only; PDF not read) |

**Teachable principle.** Checkpointing fixes *crashes*, not *drift*. As one source puts it: "A longer horizon does not by itself make execution reliable" 🟡.

### 10.3 Verified external task state

**LongHorizon-Harness** (AMAP-ML; arXiv 2608.01964, Aug 2026) ✅:
- **Problem:** existing harnesses keep execution, task state and completion assessment in one growing context, so wrong self-assessments propagate.
- **Fix:** keep the task state *outside* execution and update it **only with facts independently verified from the environment**.
- **The Manage–Execute–Audit (MEA) loop:**
  - a **manager** maintains the state and picks the next subtask
  - a **fresh-context executor** does it
  - a **read-only auditor** verifies the environment before the next round

  An AgentAdapter wraps native agent loops unchanged.
- **Results:**

  | Benchmark | Model | Before → after |
  |---|---|---|
  | WeaveBench | Qwen 3.7-Plus | 51.8% → **80.7%** |
  | Terminal-Bench 2.1 | Qwen 3.7-Plus | 69.7% → 77.2% |
  | OSWorld 2.0 | Qwen 3.7-Plus | 2.8% → 8.3% |
  | OSWorld 2.0 subset | Claude Opus 4.7 | 20.0% → 34.3% |

- **Book link:** a formalization of 3.2 (initializer/coder), 3.3 (false-completion defense) and 3.5 (read-only evaluator), combined into one loop.

**OneDayAgent** (arXiv 2608.05013, Aug 2026) ✅:
- A long-horizon harness for everyday requests that are cross-environment and multimodal.
- Three capabilities:
  1. task decomposition into bounded subtasks
  2. **global verification and repair** of the final deliverable
  3. **execution memory** under context pressure
- 0.821 on AgentIF-OneDay (104 tasks) with GLM-5.2. Runs across five backends from three families without tuning, "even as different models induce distinct execution styles".

### 10.4 Long-horizon *research* work

**Beyond Final Scores** (§8.2): agents act like engineering optimizers. Experience reuse can mislead, and harnesses mainly buy *stability*. For a long-running harness the target metric is variance across runs, not just best-of-k (connects to 5.5's stability metric).

### 10.5 Goals vs loops vs schedules

dsh separates three things the book's 3.4 lumps together (✅):

| Mechanism | What carries continuity |
|---|---|
| **Goal** | Same session, bounded rounds, durable phase including `blocked` with a reason; activation not persisted |
| **Ralph** | Fresh agents per round; only the workspace plus a bounded structured handoff |
| **Schedule** | Time-triggered follow-ups |

Hermes and OpenClaw add **cron** and **heartbeat** for personal agents (✅ Hermes cron flow / 🟡 OpenClaw heartbeat).

### 10.6 Lab ideas

1. **Crash-and-resume drill.** Kill a harness mid-tool-call, at random points over 50 trials. Count duplicated side effects and lost work, with and without commit-before-show plus idempotency keys (2.8).
2. **MEA vs single-context.** On 20 multi-step tasks, compare a single growing session against manager + fresh executor + read-only auditor. Measure false completions (3.3 metric) and success.

---

## 11. Advanced planner harnesses

### 11.1 The central question: where does the plan live, and is it enforced?

| Placement | Example | Conf. |
|---|---|---|
| **Soft guidance in the prompt** | dsh plan mode: "soft guidance"; enforcement lives in sandbox and approval, which never read plan state | ✅ |
| **Plan as a file** | Pi (PLAN.md, conversational planning); Anthropic's research lead saves the plan to memory; FS-Researcher's notes | ✅ / ✅ book 2.4 |
| **Recitation** | Manus rewrites `todo.md`, checking items off, so the plan sits at the end of context in recent attention, countering goal drift and lost-in-the-middle | ✅ Manus post (Jul 2025) |
| **Durable goal object** | dsh goals with phases, revisions and round caps; Codex goal lifecycle | ✅ / 🟡 |
| **Separate planner model or agent** | Plan-and-Act (book 3.2): a trained planner plus executor; 57.58% WebArena-Lite, 81.36% WebVoyager | ✅ book |
| **Hierarchical subgoals with folded history** | **HIPIF** (arXiv 2606.10507): trained end-to-end with explicit subgoals; completed subgoal histories are *folded*; hierarchical reflection plus subgoal-oriented process rewards. Base models can't do this reliably without training | ✅ abstract |
| **Global milestones plus local hints** | **HiPlan** (arXiv 2508.19076): a milestone library from expert demonstrations; global guide plus step-wise hints (ALFWorld, WebShop) | 🟡 (search summary; full text downloaded, not yet read) |
| **Manager owns the plan, auditor gates progress** | LongHorizon-Harness MEA (§10.3) | ✅ |
| **Generated per task** | JIT-Agent's planning module is one of four generated modules (§8.3) | ✅ |

### 11.2 What planning is worth, measured

- **Zhang et al. (arXiv 2609.20474)** ✅:
  - Plan *content* is worth +7.17 pp on τ²-bench vs a word-count-matched sham.
  - Gains are concentrated in complex tasks.
  - The *release control* (verifier) is a separate value channel. **Rule of thumb from the paper:**
    - if false passes are cheap, invest in planning
    - if they're costly, invest in the verifier first, because it captures most of the false-pass benefit at a fraction of the cost
- **Decomposition granularity** (book 4.6, inference-time alignment paper ✅): pass rate rises then falls with sub-goal count (peak at six on TB2); partial harnessing can beat full specification.
- **SICA** (book 4.5): crude reasoning or planning scaffolds can interrupt a reasoning model's own chain of thought.

### 11.3 Planning benchmarks (✅ abstracts)

- **DeepPlanning** (arXiv 2601.18137, Qwen Team, Alibaba ✅): multi-day travel and multi-product shopping with proactive information gathering, local constraints and **global constrained optimization** (time, budget). Frontier agents struggle; explicit reasoning patterns and parallel tool use help.
- **Agent Planning Benchmark (APB)** (arXiv 2606.04874): 4,209 multimodal cases, 22 domains, five settings:
  - holistic planning
  - feedback-conditioned step-wise planning
  - robustness to extraneous tools
  - robustness to broken tools
  - robustness to unsolvable tasks (calibrated refusal)

  It isolates *planning* failures from *execution* failures. APB-guided refinement improved ToolSandbox and τ²-bench execution.
- **Already in the book:** τ²-bench (3.6), TravelPlanner (in GenEnv, 5.4).

### 11.4 Lessons for a book chapter

1. **Separate planning *information* from planning *enforcement*.** Prompts carry plans; code enforces boundaries (1.7's principle, again).
2. **Plans decay in long contexts.** Keep them where attention is: recitation, files, folded history, external state.
3. **Measure planning separately** (APB) and with sham controls (Zhang et al.). Otherwise you're measuring prompt length.
4. **Planning and verification are substitutes at the margin**, and the right mix depends on what a false pass costs.

### 11.5 Lab idea

**Sham-controlled plan study.**
- Take 30 tasks from your eval suite.
- Write task plans (or generate them with a planner).
- Compare plan vs word-count-matched shuffled sham vs no plan, with paired statistics (3.6).
- Add a read-only verifier as a fourth arm.
- Report success, false-pass rate and cost, and pick the cheapest arm meeting a liability threshold.

---

## 12. Cross-cutting patterns (synthesis)

Patterns seen independently in several 2025–2026 systems. These are strong candidates for book-level "laws", because convergence across unrelated teams is evidence.

| # | Pattern | Seen in |
|---|---|---|
| P1 | **Cache-stable prompts.** Never rewrite the prefix; append updates and notices instead | Manus (KV-cache hit rate "the single most important metric"; ~100:1 input:output; 10× price gap), dsh (system prompt as appended history), Hermes (skills note on next message; prompt updates at compaction), Codex (prefix-stable, stateless) 🟡 |
| P2 | **Model-visible ⟺ logged.** Everything the model saw is reconstructable from a durable log | dsh (law), Pi Durable (commit before show), DSec (trajectory log), Polar (token-faithful capture, book 5.3) |
| P3 | **State outside the context window, verified before it's trusted** | LongHorizon-Harness (auditor), IterResearch (evolving report), FS-Researcher (KB), Manus (file system), Hermes (bounded memory files) |
| P4 | **Code mode for tool composition.** Nested tool calls stay out of context | dsh PTC (`run_code`, and a headless `demo:ptc` mode), Pi Codemode (QuickJS/WASM), Anthropic code execution with MCP (book 2.6) |
| P5 | **Hot-reloadable, reversible composition** | Cordis (formal), Pi Chord, dsh extensions. The runtime enabler for Part IV self-modification |
| P6 | **Harness as a plugin of a bigger system** | OpenClaw agent runtimes (Pi/Claude Code/Codex/Copilot), dsh external subagents (Codex, Claude Code, ACP), DeepSeek models reportedly supported inside Claude Code, OpenClaw and OpenCode 🟡 |
| P7 | **Minimal cores win surprisingly often** | Pi (4 tools, <1k-token prompt), mini-SWE-agent (~100 lines), Terminus 2, NanoBot (top of Harness-Bench), DeepSeek's own bash + edit eval harness |
| P8 | **Policy in code, honesty about defaults** | OpenClaw ("architecture decides what it can do"; approvals off by default and says so), dsh SAFETY.md and `partial` enforcement facts, Pi ("no built-in permission system"; containerize) |
| P9 | **Learning in editable text, gated by humans** | Hermes skills plus write-approval, nanobot `/dream`, Living-Harness (book 4.5), Manus "keep the wrong stuff in" |
| P10 | **Serial vs parallel test-time scaling via context policy** | DeepSeek discard strategies, IterResearch interaction scaling, Anthropic subagents, Tongyi Heavy Mode |

---

## 13. Proposed book additions

### 13.1 New Part VI — Harnesses in the Wild (case studies)

| # | Chapter | Core content | Lab | Key sources |
|---|---|---|---|---|
| 6.1 | **DeepSeek Harness: everything is a plugin** | Cordis (effects/coeffects, revertible registrations); profiles and bundles; turn/step/round/exchange; the design laws (§2.4); seams; compaction lock; goal vs Ralph; PTC; external subagents; Auto review | Dump and patch a profile; write a seam; goal vs Ralph | dsh repo docs; arXiv 2608.25512 |
| 6.2 | **The model side: DeepSeek's harness–model co-design** | V3.2 thinking retention and the user-message caveat; 1,827 synthesized environments; discard strategies; V4 DSML schema; interleaved thinking; DSec; minimal eval harness; vendor harness vs eval harness | Reproduce Summary / Discard-75% / Discard-all on a small search set | arXiv 2512.02556, 2606.19348 |
| 6.3 | **Pi: the minimal harness and its extension economy** | "If I don't need it, it won't be built"; 4 tools; <1k-token prompt; what's left out and why; cross-provider handoff; Codemode; Chord; Pi Durable; YOLO plus containers | Rebuild Pi's core loop in ~200 lines; add Codemode; measure tokens vs a 10k-token prompt | Zechner post; `earendil-works/pi` |
| 6.4 | **Hermes and the self-improving personal agent** | Bounded memory; skills as procedural memory; background review and curator; write-approval gate; cache-preserving notices; 8-layer security; gateway, cron, batch trajectories | Implement bounded memory with overflow-must-consolidate; measure drift over 30 sessions | Hermes docs; Harness-Bench |
| 6.5 | **OpenClaw and the gateway family** | Trusted gateway/untrusted execution; harness-as-plugin; lanes, heartbeat, cron; ClawHub scanning; lightweight variants; Harness-Bench comparison | Gateway with two swappable runtimes; trust-boundary red team | OpenClaw docs; Harness-Bench |
| 6.6 | **A field guide to 2026 harnesses** | The §7 comparison and the §12 convergent patterns; how to read a new harness in 20 minutes (0.1's gate, revisited) | Taxonomy sheet v2 over 10 harnesses | §7 sources |

### 13.2 New Part VII — Specialized Harnesses

| # | Chapter | Core content | Lab | Key sources |
|---|---|---|---|---|
| 7.1 | **Deep research harnesses** | Mono-context failure; orchestrator–workers; IterResearch workspace reconstruction; ReSum; discard-all; FS-Researcher; Heavy Mode; verifier agents; data synthesis for research agents; benchmarks | Four context strategies at matched budget (§9.5) | arXiv 2509.13309, 2511.07327, 2509.13313, 2602.01566, 2510.24701, 2605.29861, 2512.02556 |
| 7.2 | **Long-running harnesses** | Durability (commit before show, task state machines, trajectory logs, fast-forward); verified external task state (MEA); OneDayAgent; goals, loops and schedules; reliability vs capability (Beyond Final Scores) | Crash-and-resume drill; MEA vs single context (§10.6) | Pi Durable; arXiv 2608.01964, 2608.05013, 2608.13417; DSec |
| 7.3 | **Planner harnesses** | Where the plan lives; soft vs enforced plans; recitation; hierarchical and folded planning; planning vs verification value; planning benchmarks | Sham-controlled plan study (§11.5) | arXiv 2609.20474, 2606.10507, 2508.19076, 2601.18137, 2606.04874; Manus post |
| 7.4 | **Harness generation and representation** | JIT-Agent (trained harness generator, 4-module protocol); NLAH/IHR (natural-language harnesses); Ecdysis (cross-task evidence); code as harness | Express one 3.x workflow as an NLAH document; ablate one module | arXiv 2608.25593, 2603.25723, 2609.11677, 2605.18747 |

### 13.3 Updates to existing chapters

| Chapter | Add |
|---|---|
| 1.1 Agentic loop | dsh turn/step/round/exchange vocabulary; turn-flow diagram as a second reference loop |
| 1.2 Model interface | Manus cache lessons (P1); DSML XML tool calls; DeepSeek wire extensions outside the prefix; Codex Responses migration 🟡 |
| 1.4 Context pressure | Compaction lock bracket (dsh); DeepSeek Summary / Discard-75% / Discard-all; reasoning-retention rules and the "tools via user messages" caveat |
| 1.6 Execution env | DSec four substrates behind one SDK; "enforcement is a reported fact" (`full` vs `partial`) |
| 1.7 Policy engine | Auto review (model-as-reviewer) with its stated risks; OpenClaw's "architecture before policy" |
| 1.8 Observability | "Model-visible ⟺ logged" as a named law; recorded-session snapshot tests |
| 2.4 Subagents | External-agent subagents (Codex, Claude Code via dsh); Pi's anti-subagent argument |
| 2.6 MCP | Pi's token-cost argument against up-front MCP (13.7k/18k tokens); Codemode as reconciliation |
| 3.4 Loops | Goal vs Ralph vs schedule distinction; bounded Ralph handoff schema |
| 3.6 Evals | Sham-controlled designs; Prompt-Induced Waste (factor interactions); cost per successful task |
| 4.3 / 4.4 | Ecdysis (aggregate before promoting); JIT-Agent as Part IV's next step; **Harness² added to 4.4** (§10 section + deep-dive card, 2026-10-29) |
| 4.5 | Cordis as the runtime answer to safe self-modification; dsh `extensions` |
| 5.2 / 5.3 | DSec trajectory fast-forward; Pi among Polar's training harnesses; DeepSeek's minimal eval harness |
| Index, errata | New harnesses in the field guide; note Gemini CLI → Antigravity and Kimi CLI → Kimi Code |

---

## 14. Open questions and things to verify

1. **dsh release date and versioning.** InfoQ says v0.1 (Aug 2026), guides say 13 Aug, and some say it was internal until 31 Jul. Check the GitHub releases page and DeepSeek's X post (status 2087887408440164663).
2. **Does `dsh` power DeepSeek's own evaluation?** The V4 report describes an "internally developed evaluation framework" with bash + edit. Is it dsh's `sdk-minimal` profile, or something else? Unknown.
3. **Pi 1.0 specifics** (Codemode token savings 5,300 → 3,300, MCP via Codemode, 2,000+ extensions) are from news. Read Earendil's release notes and RFCs (`rfc.earendil.com`).
4. **OpenClaw ↔ Pi relationship today.** Pi's README points to OpenClaw as an integration, and "Why OpenClaw" lists the built-in loop plus Codex, Copilot and Claude Code plugins. Confirm whether the built-in loop is still Pi-based.
5. **Hermes self-improvement numbers.** No primary measurement found. Look for a Nous Research report, or run our own (lab 6.4).
6. **Codex "Unrolling the agent loop"** full text was blocked (403). Retry via the browser, or read the open-source `openai/codex` repo docs.
7. **arXiv 2608.22928** (safe checkpoint/fork/restore/merge): read the PDF.
8. **Deep research benchmark details** (BrowseComp size, DeepResearch Bench scoring): verify from the papers before writing 7.1.
9. **"Agent Systems with Harness Engineering"** (Frontiers of CS): get the full text and confirm the taxonomy.
10. **Ethics and safety note for Part VI.** Several harnesses ship with approvals off or "YOLO" by default. Chapters must present these as stated design choices, with the risks those projects themselves document.

---

## 15. Source list

### DeepSeek
- DeepSeek Harness repo: https://github.com/deepseek-ai/deepseek-harness (README, AGENTS.md, SAFETY.md, docs/architecture.md, docs/cordis-primer.md, docs/glossary.md, docs/subsystems/*.md, docs/tool-catalog.md, docs/deepseek-llm-api-wire-extensions.md, packages/experimental/*, packages/guard)
- Cordis paper: https://arxiv.org/abs/2608.25512 · Cordis: https://github.com/cordiverse/cordis
- InfoQ, "The Open-Sourcing of DeepSeek Harness…" (Aug 2026): https://www.infoq.com/news/2026/08/deep-seek-harness/
- DeepSeek-V3.2: https://arxiv.org/abs/2512.02556 · DeepSeek-V4: https://arxiv.org/abs/2606.19348
- awesome-deepseek-agent: https://github.com/deepseek-ai/awesome-deepseek-agent 🟡
- Secondary: Medium (Adnan Masood; Data Science in Your Pocket), deepseekharness.dev, qcode.cc, ofox.ai, cometapi.com, deepinfra blog, datacamp tutorial 🟡

### Pi
- Zechner, "What I learned building an opinionated and minimal coding agent" (30 Nov 2025): https://mariozechner.at/posts/2025-11-30-pi-coding-agent/
- Repo: https://github.com/earendil-works/pi (README; packages durable, codemode, chord; coding-agent/docs/extensions.md) · https://pi.dev
- Pi 1.0 coverage 🟡: letsdatascience.com, dutchitchannel.nl, eesel.ai, trendingtopics.eu, zeli.app

### Hermes
- Repo: https://github.com/NousResearch/hermes-agent (README; website/docs developer-guide/architecture, user-guide/features/skills, memory, user-guide/security)
- Docs: https://hermes-agent.nousresearch.com/docs/
- Secondary 🟡: emelia.io, hackernoon, heyuan110.com, candede.com

### OpenClaw family
- Repo: https://github.com/openclaw/openclaw · "Why OpenClaw": https://docs.openclaw.ai/start/why-openclaw
- nanobot: https://github.com/HKUDS/nanobot
- Roundups 🟡: itsfoss.com, bitdoze.com, clawdocs.org, dev.to

### Other harnesses
- mini-SWE-agent: https://github.com/SWE-agent/mini-swe-agent
- Codex: https://github.com/openai/codex · "Unrolling the Codex agent loop": https://openai.com/index/unrolling-the-codex-agent-loop/ (403 to fetch)
- Gemini CLI: https://github.com/google-gemini/gemini-cli
- goose: https://github.com/block/goose
- Kimi CLI: https://github.com/MoonshotAI/kimi-cli
- OpenCode: https://github.com/sst/opencode
- ToFu: https://github.com/NiuTrans/ToFu, https://arxiv.org/abs/2607.11423
- Manus, "Context Engineering for AI Agents: Lessons from Building Manus" (Yichao 'Peak' Ji, 18 Jul 2025): https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus

### Research (arXiv)
- Surveys: 2606.20683 · 2605.18747 · 2508.12752 · Frontiers of CS DOI 10.1007/s11704-026-61123-6 🟡
- Harness value and cost: 2609.20474 · 2608.13417 · 2608.01347
- Harness generation and evolution: 2608.25593 (JIT-Agent) · 2609.11677 (Ecdysis) · 2603.25723 (NLAH) · 2610.14224 (Harness², code: https://github.com/google-research/harness2)
- Deep research: 2509.13309 (WebResearcher) · 2511.07327 (IterResearch) · 2510.24701 (Tongyi DeepResearch) · 2509.13313 (ReSum) · 2602.01566 (FS-Researcher) · 2605.29861 (Ptah)
- Long-running: 2608.01964 (LongHorizon-Harness) · 2608.05013 (OneDayAgent) · 2608.22928 (checkpoint/fork; not read)
- Planning: 2606.10507 (HIPIF) · 2508.19076 (HiPlan) · 2601.18137 (DeepPlanning) · 2606.04874 (APB)
- Training-side evidence used here: 2605.24220 (Polar) · 2605.27922 (Harness-Bench)
- Anthropic, "How we built our multi-agent research system" (book 2.4 deep dive): https://www.anthropic.com/engineering/multi-agent-research-system
- Google ADK long-running agents 🟡: https://developers.googleblog.com/build-long-running-ai-agents-that-pause-resume-and-never-lose-context-with-adk/
