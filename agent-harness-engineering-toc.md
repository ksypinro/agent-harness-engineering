# Agent Harness Engineering: A Complete Curriculum

*A step-by-step deep dive into Claude Code-type agent harnesses — from the core runtime to self-evolving harnesses and harnesses that train models.*

---

## Part 0 — Orientation

- **0.1 What a harness is** — "If you're not the model, you're the harness"; harness vs. framework vs. agent; why harness design, not model choice, sets the performance frontier
- **0.2 Anatomy of a Claude Code-type system** — The three planes: core runtime, extension surface, workflow patterns; a guided dissection of one real session trace

---

## Part I — The Core Runtime (Plane 1)

- **1.1 The agentic loop** — Turn lifecycle, tool-call parsing, stop conditions, interruption/steering, compaction triggers
- **1.2 The model interface** — API client design, streaming, retries, prompt caching economics, model routing (Opus/Sonnet/Haiku tiers)
- **1.3 Context assembly & memory** — System prompt architecture, CLAUDE.md hierarchy, environment injection, just-in-time vs. up-front loading
- **1.4 Context engineering under pressure** — Isolation, reduction, retrieval; context rot; compaction strategies and their failure modes
- **1.5 The tool layer (ACI)** — Schema design as prompt engineering, execution engine, output truncation, error feedback that enables self-correction
- **1.6 The execution environment** — Sandbox as the agent's world: filesystem scoping, network policy, process isolation, ephemerality vs. persistence
- **1.7 The policy engine** — The gate between "tool call emitted" and "tool call ran": allowlists, approval tiers, auto-accept modes, human-in-the-loop design
- **1.8 The observability plane** — Per-turn tracing, tool I/O capture, replay, token/cost/latency telemetry; why every later part of this course consumes what this module produces

> **Checkpoint project:** Build a minimal harness — loop + tools + sandbox + policy gate + trace log — in Python or Swift.

---

## Part II — The Extension Surface (Plane 2)

- **2.1 Hooks** — Deterministic lifecycle scripts (PreToolUse, PostToolUse, Stop, SubagentStop, SessionStart); hooks as the user-facing API into the policy engine
- **2.2 Slash commands & output styles** — Prompt templates; when a template is enough and when it isn't
- **2.3 Skills** — Progressive disclosure, SKILL.md design, auto-activation, helper scripts; skills vs. commands vs. fine-tuning
- **2.4 Subagents** — Task-tool forking, context isolation, scoped tools/prompts, parallelism, result aggregation
- **2.5 Agent Teams** — Peer-to-peer coordination, shared task lists, self-assignment, the single-writer problem, when teams beat subagents
- **2.6 MCP & connectors** — Protocol, transports, servers/resources/prompts, deferred tool loading for large tool sets
- **2.7 Plugins & marketplaces** — Bundling skills/hooks/subagents/MCP into versioned, distributable units
- **2.8 The Agent SDK** — Building your own Claude Code-type harness headlessly; CI/CD and product embedding

> **Checkpoint project:** Package a working plugin (skill + hook + subagent + MCP config) for an iOS development workflow.

---

## Part III — Workflow Patterns for Long-Running Autonomy (Plane 3)

- **3.1 The multi-context-window problem** — Sessions as amnesiac shifts; what state must survive a context death
- **3.2 The initializer/coder split** — Spec decomposition, feature lists as anchors, first-window vs. later-window prompting
- **3.3 State artifacts & commit discipline** — Progress files, git as memory, preventing premature completion
- **3.4 Continuous-iteration loops** — Ralph Wiggum-style hook/script loops; keeping agents on rails for hours
- **3.5 Planner / generator / evaluator architectures** — Verification gates, evaluator agents, test-driven autonomy
- **3.6 Harness evals** — Regression-testing prompt and tool changes; trace-based eval suites; measuring the harness, not the model
- **3.7 Harness security** — Prompt injection via tool output, skill/plugin supply chain, data exfiltration paths, containment design

> **Checkpoint project:** Run a multi-session autonomous build with initializer, progress artifacts, and verification gates.

---

## Part IV — Research Frontier I: Self-Evolving Harnesses

- **4.1 The case for evolution** — Harness edits as behavior change without retraining; harness-as-files
- **4.2 Observability-driven evolution (AHE)** — Rollout distillation, evidence corpora, falsifiable edit predictions
- **4.3 Weakness mining (Self-Harness)** — Mine → propose → validate loops; turning model-specific failures into harness patches
- **4.4 Harness as an optimization problem** — AutoHarness, Meta-Harness, end-to-end scaffold search
- **4.5 Source-level self-evolution** — SICA → Darwin Gödel Machine → MOSS / Living-Harness; archives, bounded updates, deployment-failure signals
- **4.6 Learnable harness controllers** — HarnessBridge; learning the runtime policy for what crosses the agent–environment interface
- **4.7 The science of harness effects** — Harness-Bench, Terminal-Bench; harness-updating vs. harness-benefit; why mid-tier models gain most
- **4.8 Open problems** — Regression foresight, non-monotone evolution curves, governance of self-modifying scaffolds

---

## Part V — Research Frontier II: Harnesses That Train Models

- **5.1 The train–deploy mismatch** — Why RL stacks can't express real harnesses, and what that costs
- **5.2 Harness-native RL** — OpenForge-style training inside production harnesses; containerized rollouts at scale
- **5.3 Black-box trajectory capture** — Polar's proxy approach: LLM traffic as the RL interface
- **5.4 Data flywheels** — Error-driven curriculum generation, behavior-tree task expansion, verifiable simulation + step-wise rewards
- **5.5 Continual learning & self-evolution benchmarks** — SEAGym-style environments; retention, transfer, and evolution-vs-token-spend artifacts

