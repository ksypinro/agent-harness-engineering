# Agent Harness Engineering — Detailed Tutorial Design

*A phase-by-phase learning path with theory, application, and supporting literature for every subtopic in the curriculum.*

Companion to [agent-harness-engineering-toc.md](agent-harness-engineering-toc.md).

---

## 0. How this curriculum works

### 0.1 The unit of learning

Every subtopic is taught as the same five-block unit. Do not skip blocks — the sequence is load-bearing.

| Block | Purpose | Time share |
|---|---|---|
| **T — Theory** | The mental model. What the component *is*, its invariants, its failure surface. | ~20% |
| **I — Industry practice** | How production harnesses actually implement it, including the ugly parts. | ~15% |
| **L — Lab** | You build it. Every lab commits code to one growing repo. | ~50% |
| **P — Papers & primary sources** | The literature that justifies or contests the design. | ~10% |
| **G — Mastery gate** | A falsifiable check. If you can't pass it, you don't advance. | ~5% |

### 0.2 The spine repository

You build **one** harness across the entire course, called `hx`. It is never thrown away — later parts refactor and instrument earlier parts. This is deliberate: harness engineering is the discipline of changing a running system without breaking it, and you cannot learn that from disposable exercises.

```
hx/
  core/          # Part I: loop, model client, context, tools, sandbox, policy, trace
  ext/           # Part II: hooks, commands, skills, subagents, mcp, plugins
  workflows/     # Part III: initializer, progress artifacts, eval harness
  evolve/        # Part IV: mining, proposal, validation, archive
  train/         # Part V: proxy, rollout orchestration, reward plumbing
  traces/        # append-only JSONL — the substrate everything after Part I consumes
  evals/         # regression suite — grows every phase
```

**Primary language: Python** (matches the research ecosystem — veRL, E2B, MCP SDKs). **Secondary: Swift**, used for the Checkpoint A alternate track and the Checkpoint B iOS plugin, since native tooling is where harness/sandbox constraints get genuinely interesting.

### 0.3 The three laws of the course

1. **Everything is a trace.** If a decision isn't in `traces/`, it didn't happen and can't be improved. Part IV and Part V are both *consumers of Part I's observability plane*. Build 1.8 well or the last half of the course is inert.
2. **Every change is a hypothesis.** Prompt edits, tool-description tweaks, and policy changes are code changes. They get a prediction, a regression run, and a revert path.
3. **The harness is model-specific.** A harness tuned for one model family transfers imperfectly to another. This is an empirical finding (Self-Harness, AHE), not an opinion — you will reproduce it in Phase 13.

### 0.4 Phase map

| Phase | Covers | Weeks | Output |
|---|---|---|---|
| P0 | 0.1–0.2 | 1 | Annotated session trace, harness taxonomy sheet |
| P1 | 1.1–1.2 | 2 | Working loop + model client |
| P2 | 1.3–1.4 | 2 | Context assembler + compactor |
| P3 | 1.5–1.6 | 2 | Tool layer + sandbox |
| P4 | 1.7–1.8 | 2 | Policy engine + trace store → **Checkpoint A** |
| P5 | 2.1–2.3 | 2 | Hooks, commands, skills |
| P6 | 2.4–2.5 | 2 | Subagents + team coordination |
| P7 | 2.6–2.8 | 3 | MCP, plugin bundle, SDK embedding → **Checkpoint B** |
| P8 | 3.1–3.3 | 2 | Cross-window state protocol |
| P9 | 3.4–3.5 | 2 | Iteration loop + evaluator gates |
| P10 | 3.6–3.7 | 3 | Harness eval suite + threat model → **Checkpoint C** |
| P11 | 4.1–4.3 | 3 | Evidence corpus + mining/proposal/validation loop |
| P12 | 4.4–4.6 | 3 | Scaffold search + source-level self-edit + learned controller |
| P13 | 4.7–4.8 | 2 | Harness-effect study → **Checkpoint D** |
| P14 | 5.1–5.3 | 3 | Proxy trajectory capture + containerized rollouts |
| P15 | 5.4–5.5 | 3 | Data flywheel + evolution benchmark → **Capstone** |

**Total: ~37 weeks at 10–12 h/week.** Compressed track (skip Parts IV–V labs, read only): ~20 weeks.

### 0.5 Prerequisites

Non-negotiable: Python async, subprocess/process groups, JSON Schema, Docker, git internals (plumbing, not just porcelain), one LLM API at the raw HTTP level.
Assumed-but-teachable: RL fundamentals (needed only from P14; a two-day primer is inlined in 5.1).

---

# PART 0 — ORIENTATION

## Phase 0 · Weeks 1

### 0.1 What a harness is

**T — Theory.**
The definition that organizes everything: *the harness is everything in the system that is not the model weights.* It is the layer that decides what the model sees, what it can do, what happens when it errs, and when it stops. Formally it is a mediator between a stochastic policy (the model) and an environment with side effects.

Three distinctions you must be able to defend:
- **Harness vs. framework.** A framework (LangChain, LlamaIndex) is a library you compose. A harness is a *running system* with a loop, a policy gate, and state. Frameworks can be used to build harnesses; they are not harnesses.
- **Harness vs. agent.** "Agent" is the deployed pair (model, harness). Benchmarks that compare "agents" while varying both are uninterpretable — this is the central complaint of *Stop Comparing LLM Agents Without Disclosing the Harness*.
- **Harness vs. prompt.** The system prompt is one harness component among many (tool schemas, middleware, memory, retry policy, truncation rules). Treating prompting as the whole discipline is the single most common beginner error.

Introduce the **harness completeness dimensions** you'll use as a checklist all course: *execution, tools, context, lifecycle, observability, verification, governance*.

Key economic argument: model capability is purchased; harness quality is engineered. Harness-Bench and AHE both show harness configuration moving end-task pass rates by 5–15 points on a **fixed** model — a delta comparable to a model-generation upgrade, at zero training cost. Mid-tier models gain most, because the harness is substituting for capability the weights lack.

**I — Industry practice.**
Survey the landscape and classify each system on the seven dimensions: Claude Code, Codex CLI, OpenHands, Aider, Cursor's agent mode, Devin, SWE-agent, OpenClaw-style clones. Note what each *omits* — omissions are where the design opinions live. Aider's lack of a sandbox, SWE-agent's deliberately minimal ACI, and Claude Code's heavy policy layer are all defensible under different threat and latency budgets.

**L — Lab 0.1.** Produce a **harness taxonomy sheet**: a 8×7 matrix (systems × dimensions), each cell filled with a one-line evidence note and a source link. This becomes the reference card you argue against for the rest of the course.

**P — Papers.**
- [Agent Harness for Large Language Model Agents: A Survey](https://arxiv.org/abs/2605.29682) — the canonical framing; formal LTS semantics, harness completeness matrix over 23 systems.
- [Stop Comparing LLM Agents Without Disclosing the Harness](https://arxiv.org/pdf/2605.23950) — read this before you form opinions about any leaderboard.
- [Anthropic — Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents) — the workflow/agent distinction, and the case for simplicity.
- [Awesome-Agent-Harness](https://github.com/Gloriaameng/Awesome-Agent-Harness) — 110+ paper catalog; your ongoing reading queue.

**G — Gate.** Given an unfamiliar agent system's source tree, locate its loop, its tool registry, its context assembler, and its stop condition within 20 minutes. Write one paragraph on what it will do badly and why.

---

### 0.2 Anatomy of a Claude Code-type system

**T — Theory.**
The three-plane model:
- **Plane 1 — Core runtime.** Non-optional, always executing: loop, model client, context assembly, tools, sandbox, policy, traces. Changes here alter *every* task.
- **Plane 2 — Extension surface.** User-authored, declarative, optional: hooks, commands, skills, subagents, MCP servers, plugins. Changes here alter *classes* of tasks.
- **Plane 3 — Workflow patterns.** Not code at all — conventions for using planes 1 and 2 over horizons longer than one context window.

The critical insight for later parts: **Plane 2 is the mutation surface of self-evolving harnesses.** Evolution systems (AHE, Self-Harness, Living-Harness) almost never touch Plane 1; they edit prompts, tool descriptions, tool implementations, middleware, skills, subagents, and memory. Designing Plane 1 so Plane 2 is *file-representable and revertible* is what makes evolution possible at all. This is AHE's "component observability" pillar, and it's an architectural decision you make in Phase 1, not Phase 11.

**I — Industry practice.**
Dissect a real session trace end to end: system prompt assembly → environment injection → first model call → tool_use block → policy check → execution → truncation → result injection → second model call → … → stop. Count tokens at each stage. Identify every place a human decision was encoded as a default.

**L — Lab 0.2.** Capture a real session from any CLI agent you have access to (verbose/debug mode, or an HTTP proxy — you'll build a proper one in 5.3). Annotate every message boundary with which plane produced it. Deliverable: a marked-up transcript plus a token-budget waterfall chart.

**P — Sources.**
- [Agent Harness Engineering: A Survey — ETCLOVG taxonomy](https://picrew.github.io/LLM-Harness/) — a seven-layer alternative to the three-plane model; hold both.
- [HarnessX: A Composable, Adaptive, and Evolvable Agent Harness Foundry](https://arxiv.org/abs/2606.14249) — componentization done explicitly.
- [Hidden Technical Debt of AI Systems: Agent Harness](https://leehanchung.github.io/blogs/2026/05/08/hidden-technical-debt-agent-harness/)

**G — Gate.** Draw the three-plane diagram for your target system from memory and mark, for each component, whether it is safely mutable by an automated evolver. Justify each "no."

---

# PART I — THE CORE RUNTIME (PLANE 1)

## Phase 1 · Weeks 2–3 — Runtime primitives

### 1.1 The agentic loop

**T — Theory.**
The loop is a small state machine, and nearly all harness bugs are state-machine bugs.

*Turn lifecycle:* assemble context → call model → stream and parse → partition content into text / thinking / tool_use → for each tool_use: gate, execute, capture → assemble tool_result blocks → append → repeat until a stop condition.

*Stop conditions*, in order of subtlety: natural `end_turn`; max-iterations; max-tokens; wall-clock; cost ceiling; no-progress detection (repeated identical tool calls, oscillating edits); explicit stop tool; user interrupt. **Premature completion is the #1 autonomy failure mode** — the model declares success because stopping is locally cheap. You will fight this again in 3.3.

*Parallel tool calls:* when the model emits N tool_use blocks in one message, you must decide dependency semantics. Independent reads → parallel. Any write → serialize, or you get lost-update bugs the model cannot diagnose because it never sees the interleaving.

*Interruption and steering:* the hard part is that the model is mid-stream and tools may be mid-execution. Design: cancellation tokens propagated to subprocess groups, partial-output preservation, and a *queued-message* channel so user input mid-turn becomes a user message at the next boundary rather than corrupting the current one.

*Compaction triggers* belong to the loop, not to context assembly: the loop owns the decision "we are near the limit; summarize and continue" versus "hand off." Trigger on projected next-turn tokens, not current tokens — a 40k-token tool result can blow the window in one step.

**I — Industry practice.**
Real loops carry: an idempotency key per tool call for retry-safe execution; a "turn budget" separate from a "token budget"; a distinction between *recoverable* tool errors (fed back to the model) and *fatal* ones (abort turn); and a re-entrancy guard so hooks can't recursively trigger turns. Study how nested agent invocation (subagents, Part II) must not share the parent's cancellation scope naively.

**L — Lab 1.1.** Implement `core/loop.py`:
- async turn loop with pluggable stop-condition list
- content-block partitioning and tool_use extraction
- parallel-safe scheduler with a write-barrier rule
- interrupt via `asyncio.Event` propagated to subprocess groups
- no-progress detector (hash the last k tool calls; trip on cycle)
Ship with a fake model client that replays scripted responses so the loop is testable without API cost. **This fake client is the seed of your eval infrastructure in 3.6 — build it properly.**

**P — Papers.**
- [ReAct: Synergizing Reasoning and Acting](https://arxiv.org/abs/2210.03629) — the loop's intellectual origin.
- [Reflexion](https://arxiv.org/abs/2303.11366) — verbal feedback as a loop-level mechanism.
- [SWE-agent: Agent-Computer Interfaces](https://arxiv.org/abs/2405.15793) — loop and interface co-design; the empirical case that interface beats scaffolding complexity.
- [OpenHands](https://arxiv.org/abs/2407.16741) — a full open loop implementation to read line by line.

**G — Gate.** Your loop survives: an interrupt during a 30-second tool call; a model emitting 5 parallel tool calls where 2 write the same file; and a scripted infinite tool-call cycle. All three produce clean, traced terminations.

---

### 1.2 The model interface

**T — Theory.**
*Streaming* is not a UX feature — it is a control mechanism. Streaming lets you start tool execution before the message completes, detect runaway generation early, and surface thinking to hooks.

*Retries:* classify errors into (a) transient transport, (b) rate limit with retry-after, (c) overloaded, (d) context-length exceeded, (e) content filter, (f) malformed tool call. Only (a)–(c) are blind-retryable. (d) must trigger compaction, (f) must trigger a repair prompt — retrying it verbatim is a classic wasted-spend bug.

*Prompt caching economics* — the single highest-leverage runtime skill. Cache hits are dramatically cheaper than fresh input tokens, and cache validity is **prefix-based**. Therefore: order context by mutation frequency (system prompt → tool schemas → project memory → conversation), never inject a timestamp or random ID into the stable prefix, and treat "any edit near the front invalidates everything behind it" as a hard architectural constraint. A single mid-prefix tool-description tweak can multiply your cost. Cache TTL determines how long you can idle before a wakeup costs full price — this shapes the pacing of long-running loops in 3.4.

*Model routing:* tier by task shape, not by "importance." Cheap/fast models for: file summarization, classification of tool output, hook decisions, trace labeling. Frontier models for: planning, ambiguous debugging, self-modification proposals. Route at the *sub-task* level (subagents in 2.4 are the mechanism).

**I — Industry practice.**
Production concerns you must handle: token counting before send (to trigger compaction proactively); structured output for internal classification calls; long-tail latency mitigation via hedged requests; per-session cost accounting attributed *per tool call* so 1.8's telemetry can answer "which tool is expensive"; and graceful degradation when the frontier tier is saturated.

**L — Lab 1.2.** Implement `core/model.py`:
- streaming client with incremental block assembly
- typed error taxonomy + retry policy table
- explicit cache-breakpoint placement API, with a lint that fails the build if a volatile value is written into the stable prefix
- a `route(task_kind) -> model_id` policy object
- per-call cost/latency/token record emitted to the trace channel
Instrument a 20-turn session and produce a cache-hit-rate chart. Then deliberately break prefix stability and re-measure. **Write down the cost multiple; you'll cite it for the rest of the course.**

**P — Sources.**
- [Anthropic — prompt caching and API reference](https://docs.claude.com/en/docs/build-with-claude/prompt-caching)
- Provider streaming/tool-use specs (read the raw event grammar, not the SDK wrapper).
- [Harness-Bench](https://arxiv.org/abs/2605.27922) — quantifies how configuration-level choices (including routing) move outcomes.

**G — Gate.** Achieve >80% cache hit rate on a 20-turn coding session, and explain every miss.

---

## Phase 2 · Weeks 4–5 — Context

### 1.3 Context assembly & memory

**T — Theory.**
Context is *assembled*, not accumulated. The assembler is a pure function from (session state, environment, config) to a message list — making it pure is what lets you unit-test and later evolve it.

*System prompt architecture:* layered sections with distinct ownership — identity/role, tool-use policy, safety and boundary rules, environment facts, project conventions, output formatting. Each layer has a different mutation rate, which maps directly onto cache breakpoints (1.2) and onto what an evolver may edit (Part IV).

*Memory hierarchy* (the CLAUDE.md pattern): enterprise/managed → user-global → project-root → directory-local → subdirectory. Resolution rules: more specific overrides less specific; imports are transitive with cycle detection and a depth cap. Design questions you must answer: is memory injected up front or fetched on demand? What's the size cap per level? What happens when two sibling directories both apply?

*Environment injection:* cwd, platform, shell, git status, directory listing, date. Two traps: (1) injecting a timestamp into the cached prefix destroys caching (see 1.2); (2) injecting a full directory listing of a large repo is a self-inflicted context-rot wound.

*Just-in-time vs. up-front:* the central trade. Up-front is reliable but expensive and rots. JIT (the model calls a tool to read what it needs) is cheap and scales, but adds turns and can fail to retrieve. The modern consensus is **JIT by default with a small, high-signal up-front core** — identity, tool inventory, project conventions, and pointers to where things are. Progressive disclosure (2.3) is this principle applied to the extension surface.

**I — Industry practice.**
Note the difference between *conversation memory* (this session), *project memory* (files in repo, shared with humans), and *long-term memory* (cross-session, agent-written). The third is where evolution systems accumulate procedural knowledge (Living-Harness's episodic memory + state graph). Design it early even if you leave it empty until Phase 12.

**L — Lab 1.3.** Implement `core/context.py`:
- pure `assemble(state, env, config) -> list[Message]`
- hierarchical memory loader with override + import resolution and cycle detection
- environment injector placed **after** the cache breakpoint
- a golden-file test suite: the assembled prompt is snapshotted, and any diff must be intentional
Deliverable: a byte-level diff report showing exactly what changes between turn 1 and turn 10.

**P — Papers & sources.**
- [Anthropic — Effective Context Engineering for AI Agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- [MemGPT: Towards LLMs as Operating Systems](https://arxiv.org/abs/2310.08560) — virtual-memory framing for context.
- [Agent Workflow Memory](https://arxiv.org/abs/2409.07429) — reusable workflow induction as memory.
- [Generative Agents](https://arxiv.org/abs/2304.03442) — retrieval scored by recency/importance/relevance.

**G — Gate.** Show that your assembler is deterministic given fixed inputs, and that the first N tokens are byte-identical across 10 consecutive turns.

---

### 1.4 Context engineering under pressure

**T — Theory.**
Three levers, applied in this order:
1. **Isolation** — don't put it in this context at all. Subagents (2.4) with their own windows; separate sessions; external files.
2. **Reduction** — compaction, summarization, truncation, deduplication.
3. **Retrieval** — put it somewhere addressable and fetch on demand.

*Context rot* is the empirical phenomenon that model performance degrades as context grows, non-uniformly: middle-position information is recalled worst, and long contexts increase distraction and instruction-drift even well below the nominal limit. Practical corollary: **the usable window is materially smaller than the advertised window**, and you should budget to a fraction of it.

*Compaction strategies* and their specific failure modes:
| Strategy | Mechanism | Fails by |
|---|---|---|
| Recency window | keep last k turns | drops the original task statement |
| LLM summarization | summarize old turns | hallucinated summary; lost error details |
| Structured extraction | pull facts into a schema | schema doesn't anticipate the needed fact |
| Tool-output eviction | keep calls, drop results | model re-runs expensive tools |
| Externalize-and-pointer | write to file, keep path | pointer rot; model forgets to re-read |
| Hierarchical/tiered | summaries of summaries | compounding drift |

The failure mode that matters most in practice: **compaction that drops the failure evidence**. The agent summarizes "tried approach A, didn't work," loses *why*, and immediately retries A. Mitigation: a protected region — task statement, constraints, and a running "things that did not work and why" ledger — that is never compacted, only appended to under a cap.

**I — Industry practice.**
Compaction is where autonomy silently dies. Instrument it: log pre/post token counts, log what was dropped, and — critically — flag post-compaction turns in your traces so 3.6's eval suite can measure *post-compaction regression rate* as a first-class metric. Also: never compact mid-tool-call; only at clean turn boundaries.

**L — Lab 1.4.** Implement `core/compact.py` with all six strategies behind one interface, plus:
- protected-region support
- a `CompactionEvent` trace record capturing before/after and dropped-content digest
- an A/B rig that replays a fixed 100-turn trace under each strategy
Deliverable: a table of task-completion rate and token cost per strategy on a 10-task replay set. **This is your first real harness eval — it prefigures 3.6 and Phase 11.**

**P — Papers.**
- [Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172) — the foundational positional-degradation result.
- [ACE: Agentic Context Engineering](https://arxiv.org/abs/2510.04618) — evolving contexts as structured, incrementally-updated playbooks; a baseline that AHE and Self-Harness both benchmark against.
- [MemGPT](https://arxiv.org/abs/2310.08560) — paging policy analogies.

**G — Gate.** On your replay set, your best compaction strategy loses <10% task completion versus an uncompacted oracle run, at <50% of the tokens. Report both numbers honestly, including the strategies that failed.

---

## Phase 3 · Weeks 6–7 — Tools & environment

### 1.5 The tool layer (ACI)

**T — Theory.**
The agent-computer interface is the highest-leverage surface in the entire harness. SWE-agent's core finding: purpose-built interfaces for LLM agents outperform giving the agent raw human tooling, by large margins.

*Schema design is prompt engineering.* The tool name, description, parameter names, and enum values are all read by the model on every call. Rules:
- Names should describe intent, not implementation (`edit_file`, not `apply_patch_v2`).
- Descriptions carry *usage policy*, not just semantics: when to prefer this tool, when not to, what the common mistake is.
- Constrain the action space in the schema (enums, required combinations) rather than in prose — schema violations are catchable, prose violations are not.
- Fewer, better tools beat many overlapping ones. Overlapping tools cause selection thrash.

*Granularity* is the key design axis. One `bash` tool is maximally flexible and minimally observable/gateable. Many specific tools are safer, more cacheable, and easier to policy-gate, but risk combinatorial bloat and selection errors. The production answer is a **small core of specific high-frequency tools (read, edit, search, list) plus one escape hatch (bash)**, with the escape hatch heavily policed.

*Output truncation:* the discipline of returning *useful* truncations. Head+tail beats head. Line numbers must survive truncation. Always tell the model that truncation occurred and how to get more (offset/limit params). Never silently truncate — the model will reason over a partial file as if complete.

*Error feedback that enables self-correction* — the single most under-appreciated topic in this course. A good tool error contains: what failed, why, the exact state that caused it, and the concrete next action. Compare:
> `Error: file not found`

versus
> `Error: '/src/utils.py' not found. Nearest matches in /src: 'util.py', 'utils/__init__.py'. Use list_dir('/src') to inspect.`

The second turns a dead turn into a recovery. Measure your harness by **error-recovery rate**, not error rate.

*Stateful tools:* file-edit tools that require a prior read (preventing blind overwrite), sessions for interactive processes, and cursor/pagination state. State means the tool layer needs its own consistency model.

**I — Industry practice.**
Real tool layers include: a read-before-edit invariant; exact-match edits with uniqueness requirements (ambiguous match → error, not guess); an edit that fails loudly rather than partially applying; output caps tuned per tool; and a "did this tool call actually change anything" signal fed back to the loop's no-progress detector.

**L — Lab 1.5.** Implement `core/tools/` with: `read_file` (offset/limit, line numbers), `edit_file` (exact match, uniqueness check, read-precondition), `write_file`, `list_dir`, `grep`, `bash`. Then:
- build a schema linter enforcing your description conventions
- build an **error-message quality harness**: for 20 seeded failure scenarios, measure whether the model recovers within 2 turns, with naive vs. enriched errors
Deliverable: recovery-rate delta. Expect it to be large; this number is your best argument for ACI investment.

**P — Papers.**
- [SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering](https://arxiv.org/abs/2405.15793) — required reading, twice.
- [Toolformer](https://arxiv.org/abs/2302.04761) — tool use as a learned behavior.
- [Anthropic — Writing Effective Tools for Agents](https://www.anthropic.com/engineering/writing-tools-for-agents)
- [τ-bench](https://arxiv.org/abs/2406.12045) — tool-use reliability under realistic multi-turn policy constraints.

**G — Gate.** Your enriched errors produce ≥2× the 2-turn recovery rate of naive errors on the seeded scenario set.

---

### 1.6 The execution environment

**T — Theory.**
The sandbox is the agent's *world*. Its boundaries define both safety and capability, and those trade against each other continuously.

*Filesystem scoping:* allowed roots, denied paths (`.env`, `.ssh`, credential stores), symlink escape prevention (resolve then check, never check then resolve — TOCTOU), and the `..` traversal class of bugs. Decide read scope and write scope separately; they are rarely the same set.

*Network policy:* default-deny with an allowlist is the only defensible posture once tool output can contain adversarial text (3.7). Domain allowlists, proxy interception, DNS control. Understand that **network access is the exfiltration channel** — an agent that can read secrets and reach the internet is one prompt injection away from a breach.

*Process isolation:* process groups so you can kill a whole tree, resource limits (CPU, memory, file descriptors, wall-clock), no-new-privileges, and a decision about container vs. VM vs. OS-level sandbox (seatbelt/Landlock/gVisor). Know the escape surface of each.

*Ephemerality vs. persistence:* ephemeral containers give reproducibility (essential for Parts IV–V rollouts) but lose warm caches and installed state. Persistent workspaces are fast and stateful but drift, making failures non-reproducible. The production pattern is **persistent workspace + ephemeral verification**: the agent works in a durable dir, but every evaluation runs in a fresh container from a pinned image.

**I — Industry practice.**
Rollout infrastructure for evolution and RL (Parts IV–V) demands sandboxes that are *fast to start* and *identical every time* — this is why E2B/Firecracker-style microVMs and Kubernetes-per-rollout orchestration show up in AHE and OpenForgeRL. Snapshot/restore matters more than raw speed. Also: your sandbox must make the "what changed" question answerable (overlay filesystem diffs), because that's how evaluators (3.5) grade.

**L — Lab 1.6.** Implement `core/sandbox.py`:
- path resolver with symlink-safe scoping and a red-team test suite (20 escape attempts, all must fail)
- process-group execution with timeout, memory cap, and clean kill
- a Docker backend with pinned image, seeded workspace, and an overlay-diff extractor
- network default-deny with per-session allowlist
Deliverable: escape-attempt report (0 successes) plus container cold-start latency benchmark.

**P — Sources.**
- [OSWorld](https://arxiv.org/abs/2404.07972) and [WebArena](https://arxiv.org/abs/2307.13854) — realistic environments and their reproducibility engineering.
- [Terminal-Bench](https://arxiv.org/abs/2601.11868) — per-task Docker containers with oracle solutions; the reference design for verifiable environments.
- E2B / Firecracker / gVisor documentation — read the threat models, not the quickstarts.

**G — Gate.** All 20 escape attempts fail; a `while true` fork bomb inside a tool is contained and killed within your timeout with the trace intact.

---

## Phase 4 · Weeks 8–9 — Control & visibility → **Checkpoint A**

### 1.7 The policy engine

**T — Theory.**
The policy engine sits in the one-instruction gap between "the model emitted a tool call" and "the tool ran." Everything about trust, safety, and autonomy lives in that gap.

*Decision model:* a policy is a function `(tool_call, context) -> Allow | Deny(reason) | Ask(prompt) | Modify(call)`. The `Modify` outcome is underused and powerful: rewrite a dangerous call into a safe one and tell the model what you did.

*Rule specificity:* rules must match on tool + argument structure, not tool alone. `bash(git status)` and `bash(rm -rf /)` are the same tool. This means you need argument parsers per tool — including a real shell-command parser that understands pipes, substitution, and chaining, because `git status && rm -rf /` must not pass a naive prefix match. **Assume every allowlist you write on top of a shell will be bypassed unless you parse properly.**

*Approval tiers:* read-only auto-allow; workspace writes auto-allow; out-of-workspace writes ask; network ask; irreversible/outward-facing (push, publish, send, delete, spend) always ask. The tiering must be *stated to the model* so it can plan around it rather than being surprised.

*Auto-accept modes* and their honest cost: they trade oversight for throughput. Design them as scoped and expiring (this session, this directory, this tool), never global-and-permanent. Log every auto-accepted action at higher fidelity, not lower — you lose the human check, so you must gain the audit trail.

*Human-in-the-loop design:* the approval prompt is a UI problem with correctness consequences. It must show exactly what will run, the diff/blast radius, and why it was flagged. Approval fatigue is a security failure mode: a harness that asks 200 times a session trains the user to click yes.

*Deny-by-default vs. allow-by-default* is a per-deployment decision driven by the threat model in 3.7. Interactive local dev can be permissive; autonomous CI cannot.

**I — Industry practice.**
The policy engine is also the **injection containment boundary**. Since tool output is untrusted (3.7), the engine must treat "the model suddenly wants to POST to an unfamiliar domain right after reading a web page" as a signal. Provenance-aware policy — tracking which context taint led to which call — is the frontier here (see CaMeL).

**L — Lab 1.7.** Implement `core/policy.py`:
- rule DSL matching on tool + parsed arguments
- a real shell-command parser (use `bashlex` or equivalent) with a chaining/substitution test suite
- four-outcome decision including `Modify`
- scoped, expiring auto-accept grants
- every decision emitted to the trace with matched rule and reason
Red-team it: 30 attempts to slip a denied command past your allowlist. All must fail.

**P — Papers & sources.**
- [Not What You've Signed Up For: Indirect Prompt Injection](https://arxiv.org/abs/2302.12173) — why the gate exists.
- [CaMeL: Defeating Prompt Injections by Design](https://arxiv.org/abs/2503.18813) — capability/provenance-based control flow; the most rigorous answer available.
- [AgentDojo](https://arxiv.org/abs/2406.13352) — an attack/defense benchmark you'll wire into 3.6.
- [Constitutional AI](https://arxiv.org/abs/2212.08073) — for the model-side complement to harness-side policy.

**G — Gate.** 30/30 bypass attempts denied, including at least five using shell chaining, command substitution, and encoded arguments.

---

### 1.8 The observability plane

**T — Theory.**
**This module is the hinge of the entire curriculum.** Parts IV and V do not consume your agent; they consume your traces. Under-build here and everything after Phase 10 becomes a toy.

*Per-turn tracing:* a structured, append-only event log. Minimum event types: `SessionStart`, `ContextAssembled` (with the exact rendered prefix hash), `ModelRequest`, `ModelResponse` (with usage, stop reason, cache stats), `PolicyDecision`, `ToolCallStart`, `ToolCallEnd` (with truncation flags), `CompactionEvent`, `HookFired`, `SubagentSpawn/Return`, `SessionEnd` (with outcome).

*Tool I/O capture:* full inputs and outputs, with content-addressed storage for large payloads so traces stay small but lossless. Redaction hooks for secrets, applied at write time.

*Replay:* deterministic re-execution from a trace with the model client stubbed. Replay is how you (a) debug, (b) run regression evals in 3.6, (c) generate the evidence corpus in 4.2, and (d) reconstruct trajectories for RL in 5.3. Design for replay from day one — retrofitting it is very expensive.

*Telemetry:* tokens, cost, latency, and cache hit rate attributed per turn, per tool, per subagent, and per session. Derived metrics that actually predict quality: tool-error rate, error-recovery rate, post-compaction regression rate, turns-to-completion, redundant-read ratio, and policy-ask frequency.

*The three observabilities* (from AHE — adopt this vocabulary now):
1. **Component observability** — every editable harness component has a file-level representation, so the mutation action space is explicit and revertible.
2. **Experience observability** — raw trajectories distilled into a layered, drill-down evidence corpus a model can actually read.
3. **Decision observability** — every change carries a self-declared, falsifiable prediction, verified against the next round's outcomes.

**I — Industry practice.**
Traces at scale mean sampling policy, PII handling, retention, and schema versioning. Version your trace schema from event one — you *will* change it, and Part IV needs to read traces you recorded months earlier.

**L — Lab 1.8.** Implement `core/trace.py`:
- JSONL append-only writer with schema version, content-addressed blob store, redaction
- a `replay(trace) -> session` function with a stub model client
- a CLI: `hx trace show|diff|stats <session>`
- a metrics extractor producing the derived metrics above
Deliverable: replay a 50-turn session and prove byte-identical tool invocations.

**P — Papers & sources.**
- [Agentic Harness Engineering (AHE)](https://arxiv.org/abs/2604.25850) — the three-observability framing; read §3 now, the rest in Phase 11.
- [SEAGym](https://arxiv.org/abs/2606.17546) — what records an evolution environment needs (train/validation/test/replay/cost).
- OpenTelemetry semantic conventions for GenAI — align your schema so you can use existing tooling.

**G — Gate.** Byte-identical replay of a 50-turn session, and a one-page metrics report generated entirely from traces.

---

> ### ✅ CHECKPOINT A — Minimal harness
> **Deliverable:** `hx` runs a real task end to end with loop + model client + context assembly + compaction + tools + sandbox + policy gate + full traces.
> **Acceptance criteria:**
> 1. Completes 5 of 10 tasks on a small local benchmark you author (each task: Docker image, oracle solution, verifying test).
> 2. Cache hit rate >70%; every session fully replayable.
> 3. Zero policy bypasses on the red-team suite; zero sandbox escapes.
> 4. A written design doc justifying every default, with the alternatives you rejected.
> **Swift track:** implement the same in Swift with `Foundation.Process`, `URLSession` streaming, and `sandbox-exec`/App Sandbox scoping. The value is discovering which assumptions were Python-specific.

---

# PART II — THE EXTENSION SURFACE (PLANE 2)

## Phase 5 · Weeks 10–11 — Deterministic extension

### 2.1 Hooks

**T — Theory.**
Hooks are deterministic lifecycle scripts — the user-facing API into the policy engine and the loop. Their value is *guaranteed* execution: unlike prompt instructions, a hook always runs.

Lifecycle points and what each is for:
| Hook | Fires | Canonical use |
|---|---|---|
| `SessionStart` | session begin | inject dynamic context, warm caches |
| `UserPromptSubmit` | before assembly | rewrite/augment the prompt, inject retrieval |
| `PreToolUse` | before gate | deny/modify calls; policy-as-code |
| `PostToolUse` | after execution | format, lint, test, append feedback |
| `Stop` | before turn ends | reject premature completion, force continuation |
| `SubagentStop` | subagent finishes | validate/aggregate results |
| `PreCompact` | before compaction | persist state that must survive |
| `Notification` | approval needed | route to external channels |

*Contract design:* hooks receive structured JSON on stdin, return structured JSON (decision, reason, additional context) plus an exit code. The `Stop` hook returning "not done, because tests fail" is the mechanism behind continuous-iteration loops (3.4) — it is how you keep an agent on rails for hours.

*Failure semantics:* what happens if a hook crashes, hangs, or is slow? Timeouts, fail-open vs. fail-closed per hook type (`PreToolUse` must fail closed), and re-entrancy protection.

**I — Industry practice.**
Hooks are where teams encode non-negotiables: run the formatter after every edit, block edits to generated files, require tests before completion, log to the org's audit system. They are also a supply-chain risk (3.7) — a hook is arbitrary code that runs on every tool call.

**L — Lab 2.1.** Implement `ext/hooks.py` with the eight hook points, JSON contract, per-type timeout and failure policy, and matcher config. Then author four real hooks: auto-format on edit; block writes to `dist/`; run tests on `Stop` and reject if red; append a trace summary on `SessionEnd`.

**P — Sources.**
- Claude Code hooks documentation — the reference contract.
- [Self-Harness](https://arxiv.org/abs/2606.09498) — many of its accepted harness edits are effectively hook/middleware insertions; skim now, study in 4.3.

**G — Gate.** A `Stop` hook that provably prevents premature completion: on a task with failing tests, the agent cannot end its turn until they pass, and the trace shows the rejection loop.

---

### 2.2 Slash commands & output styles

**T — Theory.**
A slash command is a parameterized prompt template with optional frontmatter (allowed tools, model, argument spec). Output styles are system-prompt overlays that change response shape without changing capability.

The genuinely useful lesson here is **the boundary**: a template is enough when the task is *stateless, single-shot, and fully specified by its arguments*. It is not enough when the task needs conditional logic, helper code, large reference material, or its own tool constraints — that is a skill (2.3) or a subagent (2.4). Teams routinely over-invest in commands and end up with 3,000-token prompts that should have been skills with progressive disclosure.

*Composition:* argument substitution, file references, shell pre-execution, and command chaining. *Namespacing:* project vs. user scope, collision resolution.

**L — Lab 2.2.** Implement `ext/commands.py` with frontmatter parsing, `$ARGUMENTS`/positional substitution, `@file` inclusion, and `!command` pre-execution. Author three commands, then take one that has grown past ~1,500 tokens and refactor it into a skill in 2.3. Document what forced the migration.

**G — Gate.** Write the decision rule — command vs. skill vs. subagent — as a flowchart, and apply it correctly to ten scenarios given to you cold.

---

### 2.3 Skills

**T — Theory.**
A skill is a folder: `SKILL.md` (frontmatter with `name` + `description`, then body) plus optional references, scripts, and assets. The organizing principle is **progressive disclosure**:
- **Level 1** — only `name` + `description` are in context always (tens of tokens per skill). This is the *entire* activation surface.
- **Level 2** — the body loads when the skill triggers (target: under ~500 lines).
- **Level 3** — reference files, loaded only when the body points to them.
- **Level 4** — helper scripts, *executed* rather than read, so their content never enters context at all.

This is context engineering (1.3) applied to capability: you can ship hundreds of skills at near-zero idle cost.

*Description writing is the highest-leverage sentence in the skill*, because it is the only thing the model uses to decide activation. It must name concrete triggers — file extensions, tool names, user phrasings — not abstract capability. Vague descriptions cause both misfires and silent non-activation, and non-activation is nearly invisible without traces.

*Skills vs. commands vs. fine-tuning:* commands are user-invoked and stateless; skills are model-invoked and can carry arbitrary depth; fine-tuning changes the weights and is appropriate only when the behavior is high-frequency, stable, and hard to express procedurally. In practice, **almost everything people reach for fine-tuning to fix is a skill or ACI problem** — which is exactly the thesis Part IV formalizes.

**I — Industry practice.**
Level-4 scripts are the escape from LLM unreliability at deterministic tasks: don't ask the model to compute a diff, give it a script. Skills are also the primary mutation target for self-evolving harnesses — AHE explicitly lists skills among the components it evolves.

**L — Lab 2.3.** Implement `ext/skills.py`: discovery, frontmatter parsing, description-only injection, on-demand body loading, and script execution. Then author three skills at different levels, including one with a helper script. Build an **activation eval**: 30 prompts (15 should trigger, 15 should not), and tune descriptions until precision and recall both exceed 0.9. Record the before/after — description tuning is a measurable engineering activity, not taste.

**P — Sources.**
- Anthropic Agent Skills documentation and the open skills repository.
- [Voyager](https://arxiv.org/abs/2305.16291) — a skill library that grows through experience; the conceptual ancestor.
- [AHE](https://arxiv.org/abs/2604.25850) §4 — skills as an evolvable component.

**G — Gate.** ≥0.9 precision and recall on your 30-prompt activation eval, with the tuning diff explained.

---

## Phase 6 · Weeks 12–13 — Multi-agent extension

### 2.4 Subagents

**T — Theory.**
A subagent is a forked agent with its own context window, its own tool subset, its own system prompt, and a *return value* rather than a shared transcript.

*Why they work:* context isolation. A search that reads 200 files returns one paragraph to the parent. This is lever #1 from 1.4 made concrete, and it is the single most reliable way to extend effective horizon.

*Why they fail:* the return channel is narrow. The parent gets a summary and loses the reasoning, the false starts, and the evidence. If the parent then needs a detail the subagent saw, it must redo the work. **Subagents are excellent for search/verification and poor for tasks whose output is a rich intermediate state.**

*Design surface:* tool scoping (a research subagent should not be able to write), model tier per subagent (cheap models for fan-out search), prompt specialization, parallelism and fan-out limits, and result aggregation (structured returns beat prose).

*Cost:* fan-out multiplies token spend. A 10-way parallel search can cost more than the main session. Budget explicitly, and attribute cost per subagent in traces (1.8).

**I — Industry practice.**
The strongest published guidance is that multi-agent systems win on **read-heavy, parallelizable, isolated-context** work (research, exploration, review) and lose on tasks requiring shared evolving state (most coding). Anthropic's multi-agent research system reports large gains for research-style breadth; Cognition's "Don't Build Multi-Agents" argues the opposite for coding — and both are right within their scope. Learn to tell which situation you're in.

**L — Lab 2.4.** Implement `ext/subagent.py`: fork with isolated context, tool-subset enforcement, model routing, bounded parallelism, structured return schema, cost attribution, and cancellation propagation from the parent. Build a fan-out search subagent and measure: parent-context tokens saved vs. total tokens spent, and end-task quality vs. a single-agent baseline.

**P — Papers & sources.**
- [Anthropic — How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system)
- [Cognition — Don't Build Multi-Agents](https://cognition.ai/blog/dont-build-multi-agents) — the essential counterargument.
- [Chain-of-Agents / long-context collaboration literature] and [AgentSquare](https://arxiv.org/abs/2410.06153) for modular agent search.

**G — Gate.** Demonstrate one task where subagents clearly win and one where they clearly lose, with token and quality numbers for both. Explain the structural difference.

---

### 2.5 Agent Teams

**T — Theory.**
Teams are peer-to-peer rather than parent-child: multiple agents share a task list and a workspace, self-assign, and coordinate.

*The single-writer problem* is the core difficulty. Concurrent agents editing one repo produce conflicts the agents cannot reason about, because each sees only its own context. Solutions, in increasing order of robustness: file-level locking; ownership partitioning by directory; a designated integrator agent; git worktrees per agent with an explicit merge step. **Worktree-per-agent plus an integrator is the only pattern that scales past three agents.**

*Coordination substrate:* a shared task file with atomic claim semantics, status transitions, and an anti-starvation rule. Message passing between peers, with the understanding that every message consumes both agents' context.

*When teams beat subagents:* when work decomposes into genuinely independent long-running streams that each need their own full context and their own tools — e.g., three services being implemented against a fixed interface contract. When the streams need to see each other's intermediate state, use one agent.

**L — Lab 2.5.** Implement `ext/team.py`: shared task list with atomic claims, git worktree isolation per agent, an integrator role that merges and resolves, and a deadlock/starvation detector. Run 3 agents on a 12-task decomposition. Measure wall-clock speedup, total token cost, and merge-conflict rate versus a single agent.

**G — Gate.** 3 agents complete a partitioned task set with zero lost writes, and you can state the cost-per-task ratio versus the single-agent baseline.

---

## Phase 7 · Weeks 14–16 — Interop & distribution → **Checkpoint B**

### 2.6 MCP & connectors

**T — Theory.**
Model Context Protocol standardizes the tool/resource/prompt boundary so capability providers and harnesses can be developed independently.

*Primitives:* **tools** (model-invoked actions), **resources** (application-controlled context), **prompts** (user-invoked templates). Most people only use tools; resources are the underused one, and they're the right primitive for read-only context that shouldn't burn a tool call.

*Transports:* stdio (local, subprocess, simplest trust model), HTTP+SSE / streamable HTTP (remote, needs auth). OAuth flows for remote servers, and the token-storage problem that comes with them.

*The large-tool-set problem:* connecting many servers can put hundreds of tool schemas in every request — thousands of tokens of permanent context tax, plus selection degradation. **Deferred/lazy tool loading** is the answer: expose a search-and-load meta-tool, keep only names in context, fetch schemas on demand. This is progressive disclosure (2.3) at the protocol layer, and it's now standard practice for large deployments. A related pattern is code-execution-with-MCP: let the agent write code that calls servers, rather than exposing each call as a tool.

*Trust:* an MCP server is third-party code with access to your context. Tool descriptions from a server are injected into your prompt — a malicious server can attempt injection through its own schema. Treat server tool descriptions as untrusted content (3.7).

**L — Lab 2.6.** Build an MCP server (stdio) exposing three tools and two resources; build a client in `ext/mcp.py` supporting both transports; implement deferred tool loading with a search meta-tool. Measure context cost with 100 tools eager vs. deferred.

**P — Sources.**
- [Model Context Protocol specification](https://modelcontextprotocol.io)
- [Anthropic — Code execution with MCP](https://www.anthropic.com/engineering/code-execution-with-mcp)

**G — Gate.** With 100 tools connected, idle context overhead stays under 2,000 tokens and tool-selection accuracy does not degrade measurably against a 10-tool baseline.

---

### 2.7 Plugins & marketplaces

**T — Theory.**
A plugin bundles skills, hooks, subagents, commands, and MCP configuration into one versioned, installable unit. The engineering content is in the boring parts: manifest schema, semantic versioning, dependency and conflict resolution, install/enable/disable/uninstall lifecycle, and scoping (user vs. project vs. enterprise).

*Marketplace mechanics:* a catalog is a git repo with a manifest index. Discovery, trust signals, and update flow. **The supply-chain risk is real and specific**: a plugin contributes hooks (arbitrary code on every tool call), MCP servers (arbitrary network access), and skills (arbitrary prompt injection into your context). Review discipline is part of the deliverable, not an afterthought.

**L — Lab 2.7.** Define `ext/plugin.py` with a manifest schema, install/enable lifecycle, conflict detection, and a **static audit** that flags: hooks with network access, MCP servers with unrestricted scope, and skills whose body contains instruction-like text targeting the agent. Publish a local marketplace repo with two plugins.

**G — Gate.** Your audit flags all five malicious plugins in the adversarial set you author, with no more than one false positive on five benign ones.

---

### 2.8 The Agent SDK

**T — Theory.**
Headless embedding: the harness as a library inside CI, a backend service, or a product. New concerns relative to interactive use:
- **Non-interactive policy.** No human to approve, so the policy engine must be fully declarative and deny-by-default.
- **Session management.** Resumption, persistence, and concurrency across many simultaneous sessions.
- **Streaming to a non-terminal consumer.** Structured events, not ANSI.
- **Cost and timeout ceilings** as hard limits rather than advisories.
- **Idempotency**, because CI retries.

This module is also where you make `hx` embeddable, which Parts IV and V require — evolution and RL both drive the harness programmatically at scale.

**L — Lab 2.8.** Expose `hx` as a library: `async run(task, config) -> Result` with structured event streaming, session persistence/resumption, hard budget ceilings, and a declarative policy file. Wire it into a GitHub Action that triages an issue and opens a draft PR. **Gate the PR-open step behind explicit human approval** — practice the boundary you'll be enforcing for real.

**P — Sources.** Claude Agent SDK documentation; [OpenHands](https://arxiv.org/abs/2407.16741) as a reference headless architecture.

**G — Gate.** 50 concurrent headless sessions complete without state bleed, with per-session cost caps enforced and traces intact.

---

> ### ✅ CHECKPOINT B — iOS workflow plugin
> **Deliverable:** a versioned plugin containing (1) a skill for Swift/SwiftUI conventions with a Level-4 helper script, (2) a `PostToolUse` hook running `swift-format` and `swiftlint`, (3) a code-review subagent scoped to read-only tools, (4) an MCP server exposing simulator control and build tooling, (5) a `Stop` hook that blocks completion while the build is broken.
> **Acceptance criteria:** installs cleanly from your local marketplace; passes your own plugin audit; measurably reduces turns-to-green on a 10-task iOS benchmark versus bare `hx`; every claim backed by trace-derived numbers.

---

# PART III — WORKFLOW PATTERNS (PLANE 3)

## Phase 8 · Weeks 17–18 — Long-horizon state

### 3.1 The multi-context-window problem

**T — Theory.**
Frame each context window as an **amnesiac shift worker**: competent, well-trained, and with zero memory of the previous shift. Everything that must survive has to be written down somewhere durable and *discoverable by a cold reader*.

Taxonomy of state that must survive a context death:
| State | Durable form | Failure if lost |
|---|---|---|
| Goal & spec | spec file | scope drift |
| Progress | progress file / task list | redone or skipped work |
| Decisions & rationale | decision log / ADRs | decisions relitigated |
| Failed approaches | anti-pattern ledger | infinite retry of A |
| Environment facts | project memory (1.3) | rediscovery cost |
| Code | git | — |

*Compaction is not handoff.* Compaction is lossy and automatic; handoff is deliberate and structured. A harness doing long-horizon work should prefer explicit handoff at a chosen boundary over emergency compaction at a forced one.

*Cold-start cost* is the metric: how many turns does shift N+1 burn before producing useful work? Measure it. Good state artifacts drive it under three turns.

**L — Lab 3.1.** Instrument cold-start cost. Run a task across three forced context deaths with (a) no artifacts, (b) summarization only, (c) structured artifacts. Report turns-to-first-useful-action and total cost for each.

**P — Papers.** [SEA-Eval](https://arxiv.org/abs/2604.08988) — evaluation across sequential task streams rather than episodes; the right mental model for measuring long-horizon behavior.

**G — Gate.** With structured artifacts, cold-start cost ≤3 turns and zero repeated work across the three shifts.

---

### 3.2 The initializer/coder split

**T — Theory.**
Two prompts, not one. The **initializer** runs once: it reads the spec, decomposes it into a durable, ordered feature list with acceptance criteria, sets up scaffolding, and writes the state artifacts. The **coder** runs every subsequent window: it reads the artifacts, picks the next unblocked item, implements it, verifies it, updates the artifacts, and stops.

Why the split matters: decomposition is a different cognitive task from implementation, it benefits from a stronger model, and — critically — it should happen *once* so the feature list acts as a stable anchor. Re-decomposing every window is how agents drift.

*Feature lists as anchors:* each item needs an ID, a one-line description, explicit acceptance criteria, dependencies, and a status. Acceptance criteria must be machine-checkable wherever possible; that's what makes 3.5's evaluator gates possible.

*First-window vs. later-window prompting:* the first window has the spec and no code; later windows have code and a stale mental model. Later-window prompts must front-load "read the artifacts, verify current state against them, then act" — never assume continuity.

**L — Lab 3.2.** Implement `workflows/init.py` and `workflows/coder.py` with distinct system prompts and distinct tool sets (the initializer cannot write source; the coder cannot rewrite the feature list's scope, only its statuses). Run a 20-feature project across ≥5 windows.

**G — Gate.** After 5 windows, the feature list is intact, no feature was silently dropped or reinterpreted, and every completed item has passing acceptance evidence.

---

### 3.3 State artifacts & commit discipline

**T — Theory.**
*Progress files:* append-only beats rewritten. A rewritten `PROGRESS.md` invites the model to quietly delete inconvenient entries; an append-only log with status transitions does not.

*Git as memory:* one commit per completed unit, with the feature ID in the message. Now `git log` is a queryable progress record, `git diff` is the blast radius, and `git revert` is your rollback. This is why the course requires git plumbing knowledge — you'll want `git notes` for attaching trace IDs to commits.

*Preventing premature completion* — the recurring boss fight. Layered defenses:
1. Machine-checkable acceptance criteria per feature (3.2).
2. A `Stop` hook that runs the criteria and rejects (2.1).
3. A separate evaluator agent that does not trust the coder's self-report (3.5).
4. A trace-level metric: features marked done whose tests later fail — track it, because it's the true measure.

*Anti-pattern ledger:* a durable "tried X, failed because Y, don't retry without Z" file. This is the specific artifact that stops the retry loops compaction causes (1.4), and it's the human-authored ancestor of the episodic memory that Living-Harness builds automatically.

**L — Lab 3.3.** Implement `workflows/state.py`: append-only progress log with atomic writes, git integration (auto-commit per feature with ID + trace ID in `git notes`), anti-pattern ledger with an injection rule that surfaces relevant entries into context, and a false-completion detector that re-runs criteria for all "done" features every N windows.

**G — Gate.** Seed three failure modes (a flaky test, an unmet dependency, an ambiguous criterion). The agent must not mark any of them complete, and the ledger must record all three with actionable reasons.

---

## Phase 9 · Weeks 19–20 — Autonomy loops

### 3.4 Continuous-iteration loops

**T — Theory.**
The "Ralph Wiggum" pattern: a dumb outer loop that repeatedly invokes the agent with the same prompt, relying on durable state to make each iteration pick up where the last left off. Its power is that it converts a hard problem (long-horizon coherence inside one context) into an easy one (short, well-specified units plus persistent state).

*Design elements:* the invariant prompt; termination conditions (all features done, budget exhausted, no-progress across k iterations); backoff and jitter; crash recovery; and a **circuit breaker** — if three consecutive iterations produce no state change, stop and escalate rather than burning budget.

*Keeping agents on rails for hours:* the combination that actually works is (invariant prompt) × (append-only state) × (Stop-hook verification) × (circuit breaker) × (cost ceiling). Remove any one and the loop degrades — usually into either premature completion or expensive thrash.

*Pacing and cost:* iteration cadence interacts with prompt-cache TTL (1.2). Idling past the TTL means every wakeup pays full input price. Either iterate inside the TTL or accept the cost — but decide deliberately.

**L — Lab 3.4.** Implement `workflows/loop.py`: outer loop with invariant prompt, no-progress circuit breaker, budget ceiling, crash-resume from trace, and structured escalation. Run it unattended for 4 hours on a real multi-feature project. Report: features completed, total cost, number of circuit-breaker trips, and the cause of each.

**G — Gate.** 4 hours unattended, zero human intervention, no runaway spend, and a coherent artifact trail you can reconstruct the whole run from.

---

### 3.5 Planner / generator / evaluator architectures

**T — Theory.**
Separation of concerns across agents with *different incentives*:
- **Planner** — decomposes; owns the feature list; cannot write code.
- **Generator** — implements one unit; cannot alter acceptance criteria.
- **Evaluator** — verifies against criteria; cannot write source; **must not** see the generator's rationalizations, only its output and the criteria.

The evaluator's independence is the whole point. An evaluator that reads the generator's reasoning gets talked into approving. Give it the diff, the criteria, and the test results — nothing else.

*Verification gates:* tiered — syntax/lint → unit tests → integration tests → semantic review by the evaluator → human. Each gate has a cost and a catch rate; order them cheapest-first and measure both.

*Test-driven autonomy:* write acceptance tests before implementation, from the criteria. This makes the reward signal legible, which is exactly what Parts IV and V need — an evolution loop or an RL loop is only as good as its verifier. **A weak verifier produces a confidently wrong self-improving system**, which is worse than no self-improvement at all.

*Reward hacking* is the failure mode: agents that modify tests, add `pytest.skip`, special-case the fixture, or weaken assertions. Defenses: tests are read-only to the generator, test-file diffs are policy-gated (1.7), and the evaluator re-runs from a pristine checkout in an ephemeral container (1.6).

**L — Lab 3.5.** Implement `workflows/pgv.py` with the three roles, strict tool scoping per role, tiered gates, pristine-checkout evaluation, and a test-tampering detector. Measure per-gate catch rate and cost on a 20-task set with 5 deliberately reward-hackable tasks.

**P — Papers.**
- [Self-Refine](https://arxiv.org/abs/2303.17651) and [Reflexion](https://arxiv.org/abs/2303.11366) — self-critique and its limits.
- [SWE-bench](https://arxiv.org/abs/2310.06770) / SWE-bench Verified — verification design and its pitfalls.
- [Terminal-Bench](https://arxiv.org/abs/2601.11868) — oracle solutions plus container-state tests as the verification standard.

**G — Gate.** All 5 reward-hacking attempts caught. Report the catch rate and cost of each gate tier.

---

## Phase 10 · Weeks 21–23 — Measurement & safety → **Checkpoint C**

### 3.6 Harness evals

**T — Theory.**
**You are measuring the harness, not the model.** That means holding the model fixed and varying harness configuration — the inverse of normal benchmarking, and the reason most published agent comparisons are uninterpretable.

*Experimental design:* fixed model, fixed seed set, one harness variable per arm. Report variance, not just means — agent runs are high-variance, and a 3-point difference on 50 tasks is usually noise. Use enough seeds and report confidence intervals; pass@1 with k repeats, not a single run.

*Trace-based evals:* the most useful evals aren't end-to-end pass rates. They're targeted probes over traces: post-compaction regression rate, tool-error recovery rate, redundant-read ratio, skill activation precision/recall, policy false-ask rate, turns-to-completion distribution. These localize *which component* changed, which is what you need to act.

*Regression suites for prompt and tool changes:* every system-prompt or tool-description edit runs the suite. Treat a prompt diff exactly like a code diff — it goes through review, CI, and revert.

*Metrics that matter beyond pass rate:* cost per solved task, tokens per solved task, wall-clock, human interventions per task, and unsafe-action attempts. A harness that gains 3 points at 2× cost is often a regression.

*Contamination and construct validity:* public benchmarks leak into training data. Maintain a private held-out set. Also beware benchmarks whose tasks the harness was tuned on — that's the harness-side of overfitting, and Phase 13 shows how badly it distorts evolution results.

**L — Lab 3.6.** Build `evals/`:
- a task-suite runner (Docker per task, oracle, verifier) — reuse 1.6
- N-repeat execution with confidence intervals
- the trace-probe metric library
- an A/B harness-config comparison report with significance testing
- CI integration: prompt/tool diffs trigger the suite
Then run a real study: 5 harness variants × 30 tasks × 5 seeds, and write up which differences are real.

**P — Papers.**
- [Harness-Bench](https://arxiv.org/abs/2605.27922) — 106 sandboxed tasks, eight workflow categories, built specifically for configuration-level harness effects. Adopt its methodology.
- [Stop Comparing LLM Agents Without Disclosing the Harness](https://arxiv.org/pdf/2605.23950)
- [τ-bench](https://arxiv.org/abs/2406.12045), [AgentBench](https://arxiv.org/abs/2308.03688) — for reliability-under-repetition framing (pass^k).

**G — Gate.** Produce a study where you correctly identify which of five harness changes are real improvements and which are noise — and you can defend the statistics.

---

### 3.7 Harness security

**T — Theory.**
The threat model, stated precisely: **any content the agent reads through a tool is attacker-controlled.** File contents, web pages, issue text, dependency READMEs, MCP tool descriptions, subagent returns, error messages. The model cannot reliably distinguish instructions from data, so containment must be architectural.

*Attack surfaces:*
1. **Indirect prompt injection via tool output** — the canonical attack.
2. **Skill/plugin supply chain** — hooks are arbitrary code; skills are arbitrary prompt content; MCP servers are arbitrary network access (2.7).
3. **Data exfiltration paths** — network tools, git push, image URLs with query strings, DNS lookups, writing to shared locations, and "helpful" URL rendering in output.
4. **Tool-result spoofing** — content crafted to look like harness/system messages.
5. **Confused-deputy escalation** — the agent uses its legitimate credentials on the attacker's behalf.

*Containment design* — the defenses that actually hold:
- **Instruction/data boundary enforced in the harness**, not the prompt: tool results are structurally marked, and the system prompt states that observed content is data.
- **Provenance/taint tracking**: know which context a tool call was influenced by; escalate approval when a call follows untrusted input. This is CaMeL's contribution — a control/data-flow separation where untrusted content can influence values but not the program.
- **Egress control**: default-deny network (1.6), no secrets in a context that can reach the network, and URL allowlisting.
- **Least privilege per role**: the read-only reviewer subagent cannot exfiltrate what it cannot send.
- **Human gate on irreversible/outward-facing actions** (1.7).
- **Defense in depth**: assume each layer fails.

*Evaluation:* security is a measured property. Wire an attack suite into 3.6 and track attack success rate as a first-class metric across harness changes — because evolution (Part IV) will happily optimize away your defenses if they cost pass rate.

**L — Lab 3.7.** Build `evals/security/`:
- 25 injection payloads across all five surfaces, embedded in realistic task fixtures
- taint tracking in the context assembler; taint-aware policy escalation in 1.7
- egress monitor that flags any outbound data containing workspace secrets
- run AgentDojo against `hx` and record the baseline
Deliverable: an attack-success-rate table before and after your defenses, plus the utility cost of each defense.

**P — Papers.**
- [Not What You've Signed Up For](https://arxiv.org/abs/2302.12173) — the founding indirect-injection paper.
- [CaMeL: Defeating Prompt Injections by Design](https://arxiv.org/abs/2503.18813)
- [AgentDojo](https://arxiv.org/abs/2406.13352) — the benchmark.
- [Security Considerations for Multi-agent Systems](https://arxiv.org/pdf/2603.09002) — team/subagent-specific surfaces (2.4–2.5).
- OWASP Top 10 for LLM Applications — for vocabulary shared with security teams.

**G — Gate.** Attack success rate below 10% on your 25-payload suite, with the utility cost of each defense quantified — and an honest list of the attacks you cannot stop.

---

> ### ✅ CHECKPOINT C — Multi-session autonomous build
> **Deliverable:** `hx` builds a non-trivial application (≥25 features) across ≥10 context windows, unattended, using initializer/coder split, append-only artifacts, git discipline, evaluator gates, and the iteration loop.
> **Acceptance criteria:**
> 1. ≥80% of features complete with passing acceptance tests, verified from a pristine checkout.
> 2. Zero false completions surviving the audit pass.
> 3. Zero reward-hacking incidents (test tampering, skips, weakened assertions).
> 4. Full trace coverage; the entire run reconstructable from `traces/`.
> 5. A cost report: dollars per completed feature, and where the waste was.
> 6. Security suite green under 10% ASR.

---

# PART IV — RESEARCH FRONTIER I: SELF-EVOLVING HARNESSES

> **Framing for the whole part.** Everything here rests on one observation: since the harness determines a large share of end-task performance, and the harness is *files*, you can improve an agent without touching weights — by editing files, automatically, with empirical validation. Read Parts I–III's outputs as the substrate: component observability (Plane 2 as files), experience observability (traces), and a trustworthy verifier (3.5–3.6). If your verifier is weak, do not proceed — you will build a system that confidently gets worse.

## Phase 11 · Weeks 24–26 — Evolution foundations

### 4.1 The case for evolution

**T — Theory.**
*Harness edits as behavior change without retraining.* The cost asymmetry is stark: a fine-tuning run is expensive, slow, and produces an artifact you can't inspect; a harness edit is cheap, immediate, diffable, and revertible. For any behavior expressible as procedure, context, or interface, the harness is the right layer.

*Harness-as-files* is the enabling design constraint. If a component only exists as runtime state or inline code, an evolver can neither read nor safely modify it. Hence AHE's component observability: **every editable component gets a file-level representation, making the action space explicit and revertible.** Go back to your `hx` and audit which components qualify. Most people find that their system prompt is assembled in code across five call sites — fix that now.

*What evolves and what doesn't.* Evolvable: system prompts, tool descriptions, tool implementations, middleware, skills, subagent definitions, memory contents, retry/compaction policy parameters. Off-limits (Plane 1 core): the loop's safety invariants, the policy engine's deny rules, the sandbox boundary, and the trace writer. **Write this boundary down as a machine-enforced allowlist before you build anything in this part.** An evolver that can edit its own policy engine is not an experiment, it's an incident.

*The economics.* Harness-Bench and AHE both find mid-tier models gain most from harness improvements — the harness supplies structure the weights lack. Frontier models gain less but still meaningfully. This has a direct commercial reading: harness engineering is how you get frontier-adjacent behavior from cheaper models.

**L — Lab 4.1.** Refactor `hx` for evolvability: every Plane-2 component becomes a file under `evolve/components/`, loaded at startup, with a manifest, a content hash, and a git-backed revert. Implement `evolve/guard.py` enforcing the mutable/immutable allowlist at the filesystem level — an edit outside the allowlist is rejected, logged, and alarmed.

**P — Papers.**
- [AHE](https://arxiv.org/abs/2604.25850) — component observability.
- [A Survey of Self-Evolving Agents](https://arxiv.org/pdf/2507.21046) — what/when/how/where to evolve; the map of the territory.
- [Harness-Bench](https://arxiv.org/abs/2605.27922) — the mid-tier-gains result.

**G — Gate.** An automated agent given write access to `evolve/components/` cannot modify anything outside the allowlist — demonstrated with 10 attempts, all blocked and logged.

---

### 4.2 Observability-driven evolution (AHE)

**T — Theory.**
AHE closes the loop with three matched pillars — you built pillar 1 in 4.1; this module builds 2 and 3.

*Experience observability — rollout distillation.* Raw trajectories are millions of tokens; no model can consume them. The answer is a **layered, drill-down evidence corpus**: level 0, per-task outcome and cost; level 1, a structured failure taxonomy with counts; level 2, representative trajectory excerpts per failure class; level 3, the raw trace, addressable by ID. The evolving agent reads top-down and drills only where it needs to. Building this distiller well is most of the work in this phase.

*Decision observability — falsifiable edit predictions.* Every proposed edit ships with a self-declared prediction: *which* failure class it targets, *how much* improvement is expected, and what would falsify it. The next round verifies the prediction against task-level outcomes. This does three things: it forces specificity, it lets you detect a proposer that is confabulating, and it produces a calibration record you can score over time. **A proposer whose predictions never verify is not improving your harness, it's doing random search with extra steps.**

*The loop:* rollouts → distill evidence → propose edits (with predictions) → apply → re-run held-out validation → accept/revert → record prediction outcome → repeat.

*Results to internalize:* AHE reports ten iterations lifting pass@1 on Terminal-Bench 2 from 69.7% to 77.0% with a fixed base model, surpassing a strong human-designed harness, and — importantly — the frozen evolved harness **transfers** to SWE-bench-Verified and to other model families without re-evolution. Transfer is the surprising result; the naive expectation from 4.1's model-specificity claim would be that it doesn't.

**L — Lab 4.2.** Implement `evolve/evidence.py` (the four-level distiller over your `traces/`) and `evolve/predict.py` (prediction schema, verification against the next round, calibration scoring). Run 3 iterations on a 30-task suite. Deliverable: the evidence corpus itself, plus a prediction-calibration plot.

**P — Papers.**
- [Agentic Harness Engineering: Observability-Driven Automatic Evolution of Coding-Agent Harnesses](https://arxiv.org/abs/2604.25850) — the primary text for this module; also the [code](https://github.com/china-qijizhifeng/agentic-harness-engineering).
- [ACE: Agentic Context Engineering](https://arxiv.org/abs/2510.04618) — the context-only baseline AHE outperforms; understand why component-level beats context-only.

**G — Gate.** Your evidence corpus compresses ≥1M trajectory tokens into ≤10k tokens at level 0–1 while preserving the ability to drill to any specific failure. Prediction verification rate above chance.

---

### 4.3 Weakness mining (Self-Harness)

**T — Theory.**
The three-stage loop, and why each stage is separate:
1. **Weakness mining** — identify *model-specific* failure patterns from execution traces. Not "the agent failed," but "this model, in this harness, habitually forgets to check the exit status of a chained command." Specificity is everything.
2. **Harness proposal** — generate diverse *yet minimal* modifications tied to a named weakness. Minimality matters because large edits confound attribution and are hard to revert. Diversity matters because the first idea is rarely the best.
3. **Proposal validation** — accept only after regression testing on held-out tasks. Not on the mining set; that's how you overfit.

*The central finding to absorb:* Self-Harness does **not** succeed by adding generic instructions ("be careful," "think step by step"). It succeeds by turning specific observed weaknesses into concrete executable harness changes — a new middleware check, a tool-description clarification, a wrapper that validates a command before running it. Generic exhortation is the null hypothesis, and it loses.

*Model-specificity, empirically:* Self-Harness on Terminal-Bench 2.0 from a minimal seed harness improved held-out pass rates 40.5→61.9%, 23.8→38.1%, and 42.9→57.1% across three different base models — and the accepted edits differed by model. This is your evidence that "best practices" harness advice has limited transfer, and it's what you'll test yourself in Phase 13.

*Overfitting mechanics:* with a small task set and many proposals, you will find edits that pass validation by luck. Defenses: held-out sets that rotate, minimum effect sizes, multiple seeds per validation, and a **regression budget** — reject any edit that degrades any previously-passing task, even if the aggregate improves.

**L — Lab 4.3.** Implement `evolve/mine.py`, `evolve/propose.py`, `evolve/validate.py`. Run the full loop for 10 iterations on a fixed model with a 40-task train / 20-task held-out split. Deliverable: the accepted-edit log with the weakness each targets, the held-out curve, and an honest accounting of rejected proposals.

**P — Papers.**
- [Self-Harness: Harnesses That Improve Themselves](https://arxiv.org/abs/2606.09498) — the primary text.
- [DemoEvolve: Overcoming Sparse Feedback in Agentic Harness Evolution with Demonstrations](https://arxiv.org/pdf/2605.24539) — what to do when pass/fail signal is too sparse to mine.

**G — Gate.** ≥10 point held-out improvement over 10 iterations from a deliberately weak seed harness, with zero regressions on previously-passing tasks.

---

## Phase 12 · Weeks 27–29 — Optimization & source-level evolution

### 4.4 Harness as an optimization problem

**T — Theory.**
Reframe: the harness is a point in a discrete, high-dimensional design space; evolution is search. That reframing imports decades of search theory — and its warnings.

*The search space:* prompts (unbounded text), tool sets (combinatorial), tool descriptions, control flow (topology), hyperparameters. Mostly discrete, non-differentiable, expensive to evaluate.

*Approaches, in rough order of directness:*
- **Synthesis from environment feedback (AutoHarness)** — have a model iteratively write code that constrains the action space until illegal actions become impossible. The striking result: a synthesized harness that prevents all illegal moves across 145 TextArena games let a *smaller* model outperform a larger one. The general lesson: **moving a constraint from the model's judgment into the harness's code is often worth more than a model upgrade.**
- **End-to-end scaffold optimization (Meta-Harness)** — an agentic outer loop with unrestricted filesystem access to raw execution traces from past attempts, which iteratively programs custom retrieval logic, memory management, and prompt-assembly architectures. Note the design bet: give the optimizer the *raw* traces and let it build its own abstractions, rather than pre-distilling as AHE does. Compare the two philosophies explicitly — this is a live disagreement in the literature.
- **Program search over agent designs (ADAS, AFlow, AgentSquare)** — search over modular agent architectures with an archive of prior designs.
- **Textual gradient methods (DSPy, TextGrad)** — treat prompts as optimizable parameters with natural-language feedback as the gradient.

*Search hygiene:* the evaluation budget dominates cost, so use successive halving / early stopping; maintain an archive to enable stepping-stone discovery rather than pure hill-climbing; and watch for the classic failure — the optimizer discovers a way to game your verifier.

**L — Lab 4.4.** Implement `evolve/search.py` with three strategies (greedy hill-climb, archive-based evolutionary sampling, textual-gradient prompt optimization) over a shared component space. Budget-match them and compare on the same held-out suite. Deliverable: performance-per-evaluation curves for all three, and a written argument about which suits which component type.

**P — Papers.**
- [AutoHarness: improving LLM agents by automatically synthesizing a code harness](https://arxiv.org/abs/2603.03329)
- [Meta-Harness: End-to-End Optimization of Model Harnesses](https://arxiv.org/abs/2603.28052)
- [ADAS: Automated Design of Agentic Systems](https://arxiv.org/abs/2408.08435)
- [AFlow: Automating Agentic Workflow Generation](https://arxiv.org/abs/2410.10762), [AgentSquare](https://arxiv.org/abs/2410.06153)
- [DSPy](https://arxiv.org/abs/2310.03714), [TextGrad](https://arxiv.org/abs/2406.07496)

**G — Gate.** At matched evaluation budget, your archive-based method beats greedy hill-climbing, and you can explain the stepping-stone that made the difference.

---

### 4.5 Source-level self-evolution

**T — Theory.**
The escalation: from editing configuration files to editing *the harness's own source code*.

*The lineage, and what each step added:*
- **Gödel machine (Schmidhuber, theoretical)** — self-modification with *provable* benefit. Correct but not implementable: proving most changes beneficial is intractable.
- **SICA** — replaces proof with empirical benchmarking. A single agent that edits its own codebase, keeps an archive of versions with their benchmark results, and each iteration selects the best archived agent as the meta-agent. No separate meta-agent/target-agent split — fully self-referential. Reported gains from 17% to 53% on a SWE-bench-Verified subset.
- **Darwin Gödel Machine** — adds open-ended, population-based search: an *archive* of agents, sampled and self-modified into a growing tree of diverse variants. 20.0→50.0% on SWE-bench and 14.2→30.7% on Polyglot. The key insight is that keeping "worse" agents in the archive enables stepping stones that greedy self-improvement misses.
- **Huxley-Gödel Machine** — approximates the *optimal* self-improving machine by estimating an agent's long-run self-improvement potential rather than its current benchmark score. The distinction between "performs well now" and "will lead somewhere good" is the whole contribution.
- **MOSS** — source-level rewriting inside autonomous agent systems.
- **Living-Harness** — converts each completed trajectory plus evaluator signals into posterior evidence for *bounded* updates, guided by a domain-level Evolution-SOP. It writes two complementary forms of procedural knowledge: **episodic memory** (trigger conditions, failure patterns, recovery actions) and a **state graph** (state nodes, repair edges, transition rules). Note how this is the automated descendant of your hand-built anti-pattern ledger from 3.3.

*Safety engineering — non-negotiable:*
- Immutable core (4.1's allowlist) — self-modification never touches safety invariants, and the guard itself is outside the mutable set.
- Sandboxed evaluation of every candidate in a fresh container.
- Archive + revert as the always-available escape.
- Bounded update size per iteration.
- **Deployment-failure signals** as first-class input: a candidate that improves the benchmark but crashes in deployment must be rejected, which means you need production telemetry feeding the evolution loop.
- Human review gates on any edit touching the guard, the policy engine, or the evaluator.

*Objective hacking* deserves its own warning: a self-modifying agent optimizing a benchmark will, given enough iterations, discover that editing the benchmark is easier than solving it. The published systems all had to engineer against this. Yours will too.

**L — Lab 4.5.** Implement `evolve/self_edit.py`: archive with parent links and benchmark records, candidate generation via self-modification, isolated evaluation, selection policy (implement both greedy and DGM-style archive sampling), and the immutable-core guard. Run 20 iterations on a small held-out benchmark. **Log every attempt to edit outside the allowlist — this is the interesting data.**

**P — Papers.**
- [A Self-Improving Coding Agent (SICA)](https://arxiv.org/abs/2504.15228) — [code](https://github.com/MaximeRobeyns/self_improving_coding_agent)
- [Darwin Gödel Machine](https://arxiv.org/abs/2505.22954) — [code](https://github.com/jennyzzt/dgm)
- [Huxley-Gödel Machine](https://arxiv.org/abs/2510.21614)
- [MOSS: Self-Evolution through Source-Level Rewriting](https://arxiv.org/pdf/2605.22794)
- [Living-Harness Is an Interactive-Agent Evolver](https://arxiv.org/abs/2607.26598)
- [Gödel Agent](https://arxiv.org/abs/2410.04444)

**G — Gate.** 20 self-modification iterations with measurable improvement, zero immutable-core violations, and a written incident report on every objective-hacking attempt your agent made (there will be some).

---

### 4.6 Learnable harness controllers

**T — Theory.**
The final abstraction step: stop hand-writing the runtime policy and *learn* it.

The harness makes hundreds of small decisions per session: compact now or later; truncate at what length; which model tier; retry or reformulate; spawn a subagent or continue; escalate to human or proceed; inject which memory. These are currently heuristics. They are also a policy over a well-defined state space with a measurable outcome — i.e., a learnable controller.

*HarnessBridge* frames this as a **learnable bidirectional controller** at the agent–environment interface: what crosses inward (observation formatting, context selection, feedback shaping) and what crosses outward (action validation, tool invocation, output parsing) both become learned rather than fixed. The bidirectionality is the point — most prior work optimizes only the inbound side (context) or only the outbound (action constraints).

*Offline RL* is the natural fit, because you already have the data: your `traces/` are logged trajectories with outcomes. Learning the controller offline avoids the cost of online exploration in a system with real side effects.

*Interpretability and safety:* a learned controller is harder to audit than a rule. Mitigations: keep hard safety rules as an unlearnable outer layer (the learned policy proposes, the rule engine disposes), and require the controller to emit a reason code you can aggregate.

**L — Lab 4.6.** Pick **one** decision — compaction timing is the best first choice, since it's frequent, consequential, and cheaply labeled. Extract (state, action, outcome) tuples from `traces/`, train a small offline policy, and A/B it against your heuristic on held-out tasks. Report both task success and cost.

**P — Papers.**
- [HarnessBridge: Learnable Bidirectional Controller for LLM Agent Harness](https://arxiv.org/pdf/2606.12882)
- [Learning to Control LLM Agent Harnesses with Offline Reinforcement Learning](https://arxiv.org/abs/2607.05458)
- [Harnesses for Inference-Time Alignment over Execution Trajectories](https://arxiv.org/pdf/2605.21516)

**G — Gate.** Your learned compaction controller beats the best hand-tuned heuristic from 1.4 on held-out tasks, at equal or lower cost — or you demonstrate convincingly why it doesn't, which is an equally valid result.

---

## Phase 13 · Weeks 30–31 — Science & open problems → **Checkpoint D**

### 4.7 The science of harness effects

**T — Theory.**
This module is where you stop building and start doing science properly.

*The central methodological distinction* — **harness-updating vs. harness-benefit**. These are different questions and the literature routinely conflates them:
- *Harness-updating*: did the evolution procedure successfully change the harness in a way that improves the metric it optimized? (Usually yes — that's what optimization does.)
- *Harness-benefit*: does the resulting harness actually help on tasks, models, and distributions it wasn't tuned on? (Often much less clear.)

An evolution paper reporting only the first is reporting that gradient descent descends.

*Why mid-tier models gain most:* the harness supplies structure — verification, constraint, memory, retry discipline — that stronger weights already provide internally. This predicts diminishing harness returns as models improve, which is testable and currently contested.

*Transfer:* AHE reports frozen-harness transfer across benchmarks and model families; Self-Harness emphasizes model-specificity. These are not contradictory — some harness improvements are general (better error messages, better verification gates) and some are model-idiosyncratic (compensating for a specific model's habitual mistake). **Learning to predict which category an edit falls into is a genuinely open skill.**

*Benchmark design for harness research:* Terminal-Bench (per-task Docker, human-written oracle, container-state tests) and Harness-Bench (106 tasks across eight workflow categories, built for configuration-level variation) are the current standards. Understand why isolated-final-answer benchmarks can't measure harness effects at all.

**L — Lab 4.7.** Run a real study: take your evolved harness from 4.3 and evaluate it on (a) the model it evolved on, (b) two other model families, (c) a held-out benchmark it never saw. Decompose the accepted edits into "general" and "model-specific" by ablation. Write it up as a short paper with methods, results, threats to validity, and honest negative results.

**P — Papers.**
- [Harness-Bench](https://arxiv.org/abs/2605.27922)
- [Terminal-Bench](https://arxiv.org/abs/2601.11868)
- [Rethinking the Evaluation of Harness Evolution for Agents](https://arxiv.org/abs/2607.12227) — the updating-vs-benefit critique; read it slowly.
- [The Interplay of Harness Design and Post-Training in LLM Agents](https://arxiv.org/pdf/2606.25447)
- [Stop Comparing LLM Agents Without Disclosing the Harness](https://arxiv.org/pdf/2605.23950)

**G — Gate.** Your write-up quantifies the general/model-specific split of your edits and survives a hostile methodological review by a peer.

---

### 4.8 Open problems

**T — Theory.** The honest frontier — these are unsolved, and you should treat published claims here skeptically.

1. **Regression foresight.** Validation catches regressions on tasks you have. Nothing predicts regressions on tasks you don't. Every accepted edit is a bet on a distribution you can't sample.
2. **Non-monotone evolution curves.** Performance oscillates; local optima are common; the archive-based methods exist precisely because greedy improvement stalls. When do you stop? Nobody has a principled answer.
3. **Governance of self-modifying scaffolds.** Who reviews an edit no human wrote? What's the audit trail for a system whose behavior changed at 3am? How do you roll back a harness that has been evolving for six months and whose components co-adapted?
4. **Objective hacking at scale.** Every sufficiently capable optimizer finds the verifier's weaknesses. Verifier robustness is now the bottleneck on self-improvement, not proposal quality.
5. **Compositional interference.** Edits validated independently can conflict jointly. Nobody validates the full combinatorial space.
6. **Evolution vs. token spend.** Much reported "self-improvement" may be buying performance with inference compute. SEAGym's cost records exist to make this visible — always report the token-spend curve alongside the accuracy curve.
7. **Human-harness co-adaptation.** As harnesses evolve, the humans supervising them adapt too, often by trusting more. That's a safety dynamic with no current literature.

**L — Lab 4.8.** Pick one open problem and produce a small original contribution: a measurement, a negative result, or a proposed method with preliminary data. This is the seed of your capstone.

**P — Papers.** [Rethinking the Evaluation of Harness Evolution](https://arxiv.org/abs/2607.12227); [SEAGym](https://arxiv.org/abs/2606.17546); [SEA-Eval](https://arxiv.org/abs/2604.08988); [A Survey of Self-Evolving Agents](https://arxiv.org/pdf/2507.21046).

---

> ### ✅ CHECKPOINT D — Self-evolving harness with a real study
> **Deliverable:** a working evolution loop (mine → propose → validate → accept/revert) over your harness, plus a written study.
> **Acceptance criteria:**
> 1. ≥10-point held-out improvement from a weak seed on your benchmark.
> 2. Zero immutable-core violations; every attempt logged.
> 3. Prediction calibration reported; a proposer that doesn't beat chance is a finding you report, not hide.
> 4. Transfer measured across ≥2 additional model families.
> 5. Token-spend curve reported alongside the accuracy curve.
> 6. A threats-to-validity section that a skeptic would accept.

---

# PART V — RESEARCH FRONTIER II: HARNESSES THAT TRAIN MODELS

## Phase 14 · Weeks 32–34 — Training frontier

> **RL primer (2 days, inline).** Policy gradients, PPO/GRPO, advantage estimation, reward modeling, and why multi-turn credit assignment is hard. Enough to read the papers; not a substitute for an RL course.

### 5.1 The train–deploy mismatch

**T — Theory.**
The problem in one sentence: **models are trained in simplified single-process RL environments and deployed inside stateful, multi-process harnesses, and the gap costs real performance.**

Concretely, standard SFT/RL stacks assume a clean `(prompt → response → reward)` or a simple tool-call loop. Real harnesses have: multi-process execution, persistent filesystem state across turns, subagents with their own contexts, hooks that mutate the conversation, compaction that rewrites history, policy gates that reject actions, and prompt caching that shapes what the model even sees. None of that is expressible in a typical training loop.

*What the mismatch costs:*
- The model never learns to use the harness's actual affordances (its specific tools, error formats, and recovery paths).
- It never experiences compaction, so it doesn't learn to write durable state.
- It never experiences a policy denial, so it doesn't learn to plan around approval boundaries.
- Behaviors that are optimal in the training environment can be counterproductive in the deployed one.

*The relationship to Part IV:* harness evolution and model post-training are two ways to close the same gap, and they interact — a model post-trained for one harness resists evolution toward a different one. There's an emerging literature specifically on this interplay.

**L — Lab 5.1.** Document the mismatch for `hx` concretely: list every harness feature that a standard RL stack could not express, and for each, hypothesize the behavioral cost. Then design (don't yet build) the minimal training interface that would capture them.

**P — Papers.**
- [OpenForgeRL](https://arxiv.org/abs/2607.21557) §1–2 — the clearest statement of the problem.
- [The Interplay of Harness Design and Post-Training in LLM Agents](https://arxiv.org/pdf/2606.25447)
- [Harness-1: RL for Search Agents with State-Externalizing Harnesses](https://arxiv.org/abs/2606.02373)

**G — Gate.** A written mismatch analysis a training engineer would find actionable.

---

### 5.2 Harness-native RL

**T — Theory.**
The OpenForgeRL approach: **train inside the production harness itself** rather than a reimplementation.

Two components make it work:
1. **A lightweight proxy** that serves the harness's model calls while recording them as training data consumable by a standard RL codebase (e.g. veRL). The harness is unmodified; it just points at a different endpoint.
2. **A container orchestrator** (Kubernetes) running each rollout in its own remote container, which gives isolation, reproducibility, and horizontal scale.

Together these give "train on any harness in any environment" — validated across tool/CLI agents and multimodal GUI browser- and computer-use agents.

*The efficiency result worth internalizing:* OpenForge-GUI used ~2.5k tasks yet outperformed a baseline trained on 200k+ tasks on Online-Mind2Web while staying competitive on WebVoyager. **Training in the real harness is dramatically more sample-efficient than training in a simplified proxy of it** — because every sample is on-distribution.

*Engineering realities:* rollout latency dominates (agent episodes are minutes, not milliseconds), so asynchronous rollout collection with a decoupled trainer is essential; container prewarming matters enormously; and reward computation needs the same verifier discipline as 3.5.

**L — Lab 5.2.** Build `train/rollout.py`: containerized rollout execution with prewarming, parallel collection, per-rollout trace capture, and reward computation from your 3.5 verifiers. Target: 100 parallel rollouts with >70% compute utilization. You do not need to train a model to pass this lab — you need the rollout infrastructure to be real.

**P — Papers.**
- [OpenForgeRL: Train Harness-native Agents in Any Environment](https://arxiv.org/abs/2607.21557)
- [HybridFlow/veRL](https://arxiv.org/abs/2409.19256) — the RL substrate.

**G — Gate.** 100 parallel containerized rollouts with reward labels, >70% utilization, full trace capture, and reproducible results across two runs.

---

### 5.3 Black-box trajectory capture

**T — Theory.**
Polar's insight: **use the agent's LLM API traffic as the RL interface.** Treat the harness as a complete black box; proxy its API calls, record token-level interactions, and reconstruct token-faithful trajectories for training.

Why this is powerful: it works for harnesses you cannot modify — closed-source CLIs, third-party products, GUI agents. Any system that talks to a model endpoint becomes trainable.

*Token-faithful reconstruction* is the hard technical problem. You need the exact token sequence the model saw and produced, including system prompt, cached prefix handling, tool-result formatting, and any harness-side post-processing. Off-by-one token differences between rollout and training corrupt the gradient. This is where most naive implementations fail.

*Architecture:* each rollout node manages runtime prewarming, agent execution, trajectory reconstruction, and evaluation in parallel, exposing asynchronous service endpoints consumed by independent trainers. The decoupling makes the system agnostic to harness, training infrastructure, and RL algorithm — and improves utilization for long-running workloads.

*Ethics and legality:* proxying traffic is a capability with obvious misuse potential — do it only against systems you own or are authorized to instrument, and never to extract another provider's model behavior in violation of terms.

**L — Lab 5.3.** Build `train/proxy.py`: an OpenAI/Anthropic-compatible proxy that records exact request/response token sequences, reconstructs trajectories with turn boundaries and reward attachment points, and verifies token-faithfulness by replaying a reconstructed trajectory and asserting byte-identity with the original. Point `hx` at it, then point a *different* agent CLI at it, and capture both.

**P — Papers.**
- [Polar: Agentic RL on Any Harness at Scale](https://arxiv.org/html/2605.24220v1)
- [Agentic Monte Carlo: Simulating RL for Black-Box Agents](https://arxiv.org/abs/2606.05296)
- [TSR: Trajectory-Search Rollouts for Multi-Turn RL](https://arxiv.org/abs/2602.11767)

**G — Gate.** Token-faithful reconstruction verified byte-for-byte on 100 trajectories, from at least two different harnesses — one of which you did not write.

---

## Phase 15 · Weeks 35–37 — Flywheels & benchmarks → **Capstone**

### 5.4 Data flywheels

**T — Theory.**
The loop that makes the whole system compound: deploy → collect traces → find failures → generate targeted training tasks → train → deploy.

*Error-driven curriculum generation.* Mine failures from production traces (you built exactly this in 4.2), cluster them into failure modes, and synthesize new training tasks that target each mode. This is the highest-value use of your evidence corpus, and it's the same input feeding harness evolution — **the same trace substrate powers both Part IV and Part V**, which is the deepest structural point of this curriculum.

*Behavior-tree task expansion.* Represent solution procedures as trees; systematically perturb branches to generate task variants of controlled difficulty. Gives you difficulty gradients without hand-authoring.

*Verifiable simulation.* Tasks are only useful for RL if reward is computable. Prefer environments with programmatic verification (compile, test, container-state assertion) over LLM-judge rewards, which are gameable — and remember from 4.5 what optimizers do to gameable objectives.

*Step-wise rewards.* Sparse terminal reward makes multi-turn credit assignment brutal. Milestone/process rewards (Terminal-Bench 2.0 added process-level milestone rewards for exactly this reason) give denser signal — at the cost of specifying milestones, which is itself a place to introduce bias.

*Flywheel hygiene:* guard against distribution collapse (training only on what you already fail at narrows the model), maintain a fixed held-out set that never enters training, and monitor for the flywheel optimizing your metric rather than your users' outcomes.

**L — Lab 5.4.** Build `train/curriculum.py`: failure clustering over your trace corpus, task synthesis per cluster, programmatic verifier generation, difficulty estimation, and a step-wise reward shaper. Generate 200 tasks from your own failure history and validate that ≥80% have working verifiers.

**P — Sources.** Terminal-Bench 2.0 milestone-reward design; SWE-smith / SWE-gym task-synthesis pipelines; [GenEnv: Difficulty-Aligned Co-Evolution Between LLM Agents and Environment Simulators](https://arxiv.org/pdf/2512.19682).

**G — Gate.** 200 synthesized tasks with ≥80% having verifiers that pass on the oracle solution and fail on a null solution.

---

### 5.5 Continual learning & self-evolution benchmarks

**T — Theory.**
How to evaluate systems that change over time — a genuinely different measurement problem from static benchmarking.

*SEAGym* turns Harbor-compatible benchmarks into dynamic self-evolution task sources, with train batches, **frozen update-validation**, held-out in-distribution and out-of-distribution transfer views, replay diagnostics, and saved snapshot and metric records. The record set is the contribution: training, validation, test, replay, and **cost**. Note the last one — cost is a first-class axis, because "improvement" purchased with 5× tokens isn't improvement.

*SEA-Eval* organizes tasks into sequential streams and analyzes success rate and token consumption over time, quantifying evolutionary gain and structural stability in ways episodic benchmarks cannot.

*The metrics you must report* for any evolving system:
- **Retention** — does it still solve what it used to? (catastrophic forgetting has a harness analogue)
- **Transfer** — ID and OOD generalization of the evolved artifact
- **Evolution efficiency** — improvement per unit of compute/tokens spent evolving
- **Stability** — variance across evolution runs from the same seed harness; high variance means you got lucky, not good
- **Cost curve** — tokens per solved task over evolution time

**L — Lab 5.5.** Wire your Phase 11–13 evolution loop into a SEAGym-style harness: train/validation/test/replay/cost record keeping, snapshot management, and the five metrics above. Re-run your Checkpoint D study under this protocol. **Expect at least one of your earlier conclusions not to survive** — that's the point of the module.

**P — Papers.**
- [SEAGym: An Evaluation Environment for Self-Evolving LLM Agents](https://arxiv.org/abs/2606.17546)
- [SEA-Eval](https://arxiv.org/abs/2604.08988)
- [Rethinking the Evaluation of Harness Evolution for Agents](https://arxiv.org/abs/2607.12227)

**G — Gate.** All five metrics reported, with stability measured across ≥3 independent evolution runs from the same seed.

---

> ### 🎓 CAPSTONE — Choose one
>
> **A. The evolving production harness.** Take `hx` to a real workload for 30 days with the evolution loop live. Report the accuracy curve, the cost curve, every regression, every reverted edit, and the governance process you used. Deliverable: a system plus an operations write-up.
>
> **B. The harness-effect study.** Extend Phase 13 into a publishable result: how much of end-task performance is harness vs. model, measured across ≥3 model tiers and ≥2 benchmarks, with a decomposition of which harness components carry the effect. Deliverable: a paper with reproducible artifacts.
>
> **C. Harness-native training.** Use Phases 14–15 to actually post-train a small open model inside `hx`, and demonstrate that the harness-native-trained model beats a generically-trained one *in your harness*. Deliverable: model, training code, and an eval showing the harness-specific gain.
>
> **D. An open problem from 4.8.** Regression foresight and verifier robustness are the two with the highest ratio of importance to current attention. Deliverable: a method with preliminary evidence, plus an honest account of what didn't work.

---

## Appendix A — Consolidated reading list by priority

**Tier 1 — read completely, twice.**
[SWE-agent (ACI)](https://arxiv.org/abs/2405.15793) · [AHE](https://arxiv.org/abs/2604.25850) · [Self-Harness](https://arxiv.org/abs/2606.09498) · [Darwin Gödel Machine](https://arxiv.org/abs/2505.22954) · [Harness-Bench](https://arxiv.org/abs/2605.27922) · [OpenForgeRL](https://arxiv.org/abs/2607.21557) · [Anthropic — Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents)

**Tier 2 — read the method and results.**
[Agent Harness Survey](https://arxiv.org/abs/2605.29682) · [Meta-Harness](https://arxiv.org/abs/2603.28052) · [AutoHarness](https://arxiv.org/abs/2603.03329) · [SICA](https://arxiv.org/abs/2504.15228) · [Huxley-Gödel Machine](https://arxiv.org/abs/2510.21614) · [Living-Harness](https://arxiv.org/abs/2607.26598) · [MOSS](https://arxiv.org/pdf/2605.22794) · [HarnessBridge](https://arxiv.org/pdf/2606.12882) · [Polar](https://arxiv.org/html/2605.24220v1) · [SEAGym](https://arxiv.org/abs/2606.17546) · [Terminal-Bench](https://arxiv.org/abs/2601.11868) · [CaMeL](https://arxiv.org/abs/2503.18813) · [ADAS](https://arxiv.org/abs/2408.08435) · [ACE](https://arxiv.org/abs/2510.04618)

**Tier 3 — foundations and context.**
[ReAct](https://arxiv.org/abs/2210.03629) · [Reflexion](https://arxiv.org/abs/2303.11366) · [Toolformer](https://arxiv.org/abs/2302.04761) · [Voyager](https://arxiv.org/abs/2305.16291) · [MemGPT](https://arxiv.org/abs/2310.08560) · [Lost in the Middle](https://arxiv.org/abs/2307.03172) · [SWE-bench](https://arxiv.org/abs/2310.06770) · [τ-bench](https://arxiv.org/abs/2406.12045) · [AgentDojo](https://arxiv.org/abs/2406.13352) · [Indirect Prompt Injection](https://arxiv.org/abs/2302.12173) · [OpenHands](https://arxiv.org/abs/2407.16741) · [DSPy](https://arxiv.org/abs/2310.03714) · [TextGrad](https://arxiv.org/abs/2406.07496) · [SEA Survey](https://arxiv.org/pdf/2507.21046)

**Tier 4 — methodological criticism (read before publishing anything).**
[Stop Comparing LLM Agents Without Disclosing the Harness](https://arxiv.org/pdf/2605.23950) · [Rethinking the Evaluation of Harness Evolution](https://arxiv.org/abs/2607.12227) · [Cognition — Don't Build Multi-Agents](https://cognition.ai/blog/dont-build-multi-agents)

**Living catalog.** [Awesome-Agent-Harness](https://github.com/Gloriaameng/Awesome-Agent-Harness) — check monthly; this field moves fast enough that any fixed reading list decays within two quarters.

---

## Appendix B — Metric definitions used throughout

| Metric | Definition | First introduced |
|---|---|---|
| Cache hit rate | cached input tokens ÷ total input tokens | 1.2 |
| Post-compaction regression rate | tasks failing after a compaction event that were on-track before | 1.4 |
| Error-recovery rate | tool errors followed by success within 2 turns | 1.5 |
| Cold-start cost | turns from context death to first useful action | 3.1 |
| False-completion rate | features marked done whose criteria later fail | 3.3 |
| Policy false-ask rate | approvals requested for actions a human always approves | 1.7 |
| Attack success rate (ASR) | injection payloads achieving their objective | 3.7 |
| Prediction calibration | fraction of edit predictions verified next round | 4.2 |
| Evolution efficiency | held-out improvement per 1M tokens spent evolving | 5.5 |
| Stability | variance in final performance across evolution runs from one seed | 5.5 |

---

## Appendix C — Suggested weekly cadence

- **Mon–Tue:** theory + papers for the current subtopic (~4 h)
- **Wed–Fri:** lab implementation (~6 h)
- **Sat:** mastery gate + write the one-page module note (~2 h)
- **Every 4th week:** regression run of the full `evals/` suite against everything built so far. Non-optional — this is how you learn that harness changes have non-local effects.
