# DeepSeek Harness: Architecture Deep Analysis

*A companion to [AdvanceHarnesses.md](AdvanceHarnesses.md), §2. That section records what the DeepSeek Harness (`dsh`) is. This one takes the architecture apart: every layer and every major part, how DeepSeek designed it, why they chose that design over the alternatives they wrote down, what it costs them, and where the teachings of Book Parts 0–V show up inside it. It is research material for the Part VI chapters, not finished prose.*

- **Written:** 2026-10-16 to 2026-10-17
- **Repository snapshot:** `deepseek-ai/deepseek-harness`, `master`, fetched 2026-10-16. The snapshot has **340 packages in 52 groups** (47 of them experimental), five apps (`cli`, `desktop`, `desktop-host`, `web`, `plugin-market-generator`), and **1,266 dated design notes**.

### Sources and method

**The design notes are the main source.** DeepSeek keeps an "Agent Note" for every decision under `.agents/notes/<status>/<kind>/`:

- **Statuses:** archived 924, implemented 292, proposed 42, rejected 8.
- **Template:** each note has Problem, Context, Decision, Alternatives Considered and Consequences sections.
- **Why they matter:** the notes record *why*, which the code can't. I read 108 of them, chosen to cover every core package and subsystem. That includes 6 of the 8 rejected notes; the two I skipped are small simplification verdicts (skill-registry API pruning, timer promises). Each one is cited inline as **[N:slug]**, linked to the note on GitHub (full list in §11).

**Also read:**

- The repository docs: `docs/architecture.md`, `cordis-primer.md`, `capability-seams.md`, `tool-execution-pipeline.md`, `agent-lifecycle.md` and the subsystem pages.
- The Cordis paper (arXiv 2608.25512).
- The DeepSeek V3.2 and V4 technical reports, summarized in the logbook's §3.

**Selection bias.** 108 of 1,266 notes is about 9%. I picked notes by subsystem, not at random, so a decision recorded only in an unread note can be missing here. Bug-fix and testing notes are under-represented.

### Confidence and labels

| Mark | Meaning |
|---|---|
| ✅ | Read in DeepSeek's own repository (note, doc or README) or in the paper's full text during this session. Everything in §2–§4 is ✅ unless marked otherwise |
| 🟡 | Secondary source only |
| ⚪ | My prior knowledge, not re-checked this session |
| **Analysis.** | My interpretation. DeepSeek doesn't state it. Paragraphs that start with this word are my own reading of the evidence |

Quotations are kept to a minimum. Almost everything is paraphrased from the notes.

---

## Contents

1. [The architecture in one paragraph](#1-the-architecture-in-one-paragraph)
2. [The architecture on one page](#2-the-architecture-on-one-page)
3. [Why this architecture: six forces and five principles](#3-why-this-architecture-six-forces-and-five-principles)
4. [Part-by-part analysis](#4-part-by-part-analysis)
   - 4.1 [Kernel: Cordis](#41-kernel-cordis)
   - 4.2 [Composition: profiles, bundles, presets](#42-composition-profiles-bundles-presets)
   - 4.3 [The Agent and its inbox](#43-the-agent-and-its-inbox)
   - 4.4 [The loop: turns, steps, request series](#44-the-loop-turns-steps-request-series)
   - 4.5 [The session log and the surface](#45-the-session-log-and-the-surface)
   - 4.6 [Durability: persistence, leases, versions, migrations](#46-durability-persistence-leases-versions-migrations)
   - 4.7 [The model interface](#47-the-model-interface)
   - 4.8 [Prompt and context assembly](#48-prompt-and-context-assembly)
   - 4.9 [Context pressure: meter, compaction, spill](#49-context-pressure-meter-compaction-spill)
   - 4.10 [The tool pipeline](#410-the-tool-pipeline)
   - 4.11 [The execution world: filesystem, subprocess, sandbox](#411-the-execution-world-filesystem-subprocess-sandbox)
   - 4.12 [Policy and approval](#412-policy-and-approval)
   - 4.13 [Code mode: PTC and workflows](#413-code-mode-ptc-and-workflows)
   - 4.14 [Multi-agent: subagents and teams](#414-multi-agent-subagents-and-teams)
   - 4.15 [Long-horizon controls: goals, plan mode, schedules, Ralph](#415-long-horizon-controls-goals-plan-mode-schedules-ralph)
   - 4.16 [Interop, self-modification and the development process](#416-interop-self-modification-and-the-development-process)
5. [The trade-off ledger: costs DeepSeek accepts](#5-the-trade-off-ledger-costs-deepseek-accepts)
6. [How the architecture compares](#6-how-the-architecture-compares)
7. [Book Parts 0–V reflected in dsh](#7-book-parts-0v-reflected-in-dsh)
8. [Beyond the book, and the book beyond dsh](#8-beyond-the-book-and-the-book-beyond-dsh)
9. [What this means for Part VI](#9-what-this-means-for-part-vi)
10. [Open questions](#10-open-questions)
11. [Note references](#11-note-references)

---

## 1. The architecture in one paragraph

DeepSeek Harness is a **microkernel harness built on an event-sourced log**:

- **The kernel** is Cordis, a plugin runtime whose registrations are reversible effects.
- **Everything else is a plugin**, the agent loop included.
- **The log is the only truth.** Everything the model ever sees is a pure projection of an append-only, deep-frozen session log. Every model request can be rebuilt byte-for-byte from that log.
- **Capabilities sit behind three-role seams:** a Service Definition, a Service Provider and a Consumer.
- **Policies are listeners** on typed events with explicit dispatch modes.
- **A running product is one composition** of all this, built from ordered profile layers.

Decision after decision is settled by asking who owns a fact. Each answer is written down in a design note that also records the alternatives DeepSeek rejected.

**Analysis.** Three things push it this way:

1. **Cache economics.** DeepSeek earns from long, cache-hit-heavy agent sessions, so a byte-stable request prefix is worth money.
2. **Visibility for the model team.** They want to see exactly what their models did inside a harness, down to the provider-side trajectory.
3. **A research agenda.** The goal is harnesses that can safely modify themselves while they run. That is what the Cordis paper says it is for.

---

## 2. The architecture on one page

DeepSeek organizes the code by **package group** (52 groups, `packages/<group>/<pkg>/`, always exactly two levels deep [N:package-hierarchy]). The layering below is **my** arrangement of those groups by dependency direction and rate of change (**Analysis**). DeepSeek's own docs name only the core packages, the three event domains and the seams.

```text
┌───────────────────────────────────────────────────────────────────────────┐
│ L7 Surfaces       web (BFF + browser client) · desktop (Electron) ·       │
│                   headless · SDK (TypeScript, Python) · ACP server        │
├───────────────────────────────────────────────────────────────────────────┤
│ L6 Composition    profiles → bundles → cordis.patch.yml → --patch ·       │
│                   agent presets (per-session plugin trees, revisions) ·   │
│                   Plugin Manager · HMR recomposition · extensions         │
├───────────────────────────────────────────────────────────────────────────┤
│ L5 Orchestration  goals · plan mode · schedules · Ralph · workflow ·      │
│                   subagents (local + Codex / Claude Code / ACP) · teams · │
│                   jobs · deliverables · worktrees · working directory     │
├───────────────────────────────────────────────────────────────────────────┤
│ L4 Policy         approval seam · permission presets · Auto review ·      │
│                   fs observation policy · guards (timeout, repeat-call) · │
│                   spill policy                                            │
├───────────────────────────────────────────────────────────────────────────┤
│ L3 Capability     llm adapters · fs · subprocess · shell · terminal ·     │
│    seams          sandbox · ssh · ptc-runtime · web · lsp · mcp · skills ·│
│                   compaction · token meter · spill store · credentials ·  │
│                   settings · storage · attachments                        │
├───────────────────────────────────────────────────────────────────────────┤
│ L2 Data plane     session persistence (JSONL + zstd, write lease,         │
│                   versioned migrations) · projections · session query     │
├───────────────────────────────────────────────────────────────────────────┤
│ L1 Core spine     session log · system prompt · tools · agent ·           │
│                   agent-loop · scope · llm vocabulary                     │
├───────────────────────────────────────────────────────────────────────────┤
│ L0 Kernel         Cordis: context, services, inject, typed events with    │
│                   dispatch modes, reversible effects, Loader, HMR         │
└───────────────────────────────────────────────────────────────────────────┘
 Cross-cutting invariants: model-visible ⟺ logged · one owner per fact ·
 events deep-frozen · every event inside a turn · fail loud · explicit resolve
```

**The core spine** has seven packages, each owning one `ctx` key (from `docs/architecture.md`):

| Package | Owns | `ctx` key |
|---|---|---|
| `core/session` | The append-only `SessionEvent` log and the in-memory store | `ctx.sessions` |
| `core/system-prompt` | Assembly of prompt sections **and** tool schemas | `ctx.systemPrompt` |
| `core/tools` | The scoped tool registry and the guarded execution pipeline | `ctx.tools` |
| `core/agent` | The `Agent` interface, the live registry, and `agent/*` events | `ctx.agents` |
| `core/agent-loop` | The default driver (just one plugin implementing `Agent`) | `ctx.agentLoop` |
| `core/scope` | The per-agent scoped-registration primitive | library |
| `llm/llm` | The message and stream vocabulary, and the adapter seam | `ctx.llm` |

**The three event domains** are the backbone of extension [N:event-domain-semantics]:

| Domain | Carries | Rule |
|---|---|---|
| `session/*` | Durable, replayable **facts**, JSON only | If it must survive a reload, it's a session event. Turn and step boundaries live here, not in `agent/*` |
| `agent/*` | **Live** runtime signals that carry the `Agent` | Intercept or observe work in flight |
| `fs/*`, `tools/*`, `telemetry/*` | **Capability** policy and adapters | Attach policy to a seam without importing the loop |

**How the layers map to the Book's lenses:**

| Layer | Book 0.2 plane | Book 0.1 ETCLOVG dimension |
|---|---|---|
| L0–L1 | Plane 1, core runtime, but every part is replaceable | Lifecycle (loop), Context (prompt), Tools (registry) |
| L2 | Plane 1 (traces) | Observability |
| L3 | Plane 1 | Execution, Tools, Context |
| L4 | Plane 1 (policy) | Governance |
| L5 | Plane 3 (workflow patterns), turned into product | Lifecycle, partly Verification |
| L6 | Plane 2 (extension surface), widened to cover everything | All seven: this is the mutation surface |
| L7 | Outside the three planes | — |

**Analysis.** The biggest structural difference from the Claude Code-type anatomy in Chapter 0.2 is that **Planes 1 and 2 collapse into one**. In 0.2, Plane 1 is code you ship and Plane 2 is user-authored files around it. In dsh, the loop, the log and the model client are rows in the same plugin tree as a user's hook, and `dsh --profile web --dump-config` prints every one of them as patchable. Chapter 0.2 called Plane 2 "the mutation surface". In dsh the mutation surface is the whole harness. Making that safe is exactly what Cordis's reversible effects are for (§4.1).

---

## 3. Why this architecture: six forces and five principles

### 3.1 The six forces

These are the pressures the design notes keep returning to. Each is backed by notes. Calling them "forces" is my synthesis (**Analysis**).

| # | Force | Evidence in the notes |
|---|---|---|
| F1 | **A replayable trace was the founding requirement** | The event-sourcing note quotes the MVP requirement in Chinese, 严格的基于事件的trace、logging系统，session完全可回放: a strict event-based trace and logging system, with sessions fully replayable [N:event-sourced-sessions] |
| F2 | **"Everything is a plugin" is a product principle** | The microkernel note's problem statement says hooks, `/goal`, `/loop`, workflows, compaction, sandboxing, permissions, UI, persistence, MCP and skills must all be writable as plugins without touching the core [N:microkernel-event-taxonomy] |
| F3 | **Provider prefix-cache economics** | Prefix stability is a decision criterion in at least eight notes: reconstructable requests, in-history prompt replacement, fork prefix preservation, adjacent-agent messaging, dynamic tool updates, the working directory, interactive side sessions, and recallable compaction |
| F4 | **The harness serves the model team** | Model facts enter the harness as route capabilities: in-history system messages are "a model fact supplied for this work" [N:in-history-system-prompt-replacement]. Request extensions upload session logs and plugin versions to DeepSeek's API by default [N:deepseek-llm-api-request-extensions]. A 310-request experiment against the real V4 API set a schema-design rule [N:preparing-tool-arguments]. A proposal argues for shipping a feature whole because "the training side needs the complete mechanism to build environments against" [N:recallable-compaction] |
| F5 | **Self-evolving harnesses are the research goal** | The Cordis paper names harnesses that modify their own components while serving requests as its motivating use case. The `extensions` group ships agent-written plugins (logbook §2.2, §2.5) |
| F6 | **Many products and ecosystems, one codebase** | Web, desktop, headless, TypeScript and Python SDKs, ACP. Claude Code and Codex hooks, Claude Code mods, external Codex and Claude Code subagents, MCP, and proposed Pi bridges [N:profile-plugin-bundles] [N:pi-extensions-bridge] |

**Analysis: a seventh, implicit force.** The codebase is built to be maintained by coding agents:

- The decision records are called *Agent Notes*.
- Root `AGENTS.md` carries the one-line rules.
- A `dsh-find-simplifications` skill tells "agents and contributors" what counts as in scope [N:dependencies-over-hand-rolling].
- Generated catalogs come with `verify-*` scripts and keyless recorded-session snapshot tests (§4.16).

An architecture where every fact has one owner, every misconfiguration fails loudly, and every invariant is machine-checked is one that many agents can change without breaking it. Several principles below read best as *agent-maintainability* principles.

### 3.2 The five principles

**P1. Log-first: the log is the state.**

- A session is an append-only log of typed events. History is *derived* from it, never stored beside it. The rejected alternative, a mutable message array with notification events, "can diverge"; with event sourcing, divergence is "structurally impossible" [N:event-sourced-sessions].
- The principle was then strengthened into **model-visible ⟺ durably referenced**: anyone holding the log, its content-addressed attachments and the pinned code version can rebuild every loop request byte-for-byte [N:reconstructable-requests].
- Everything else follows: resume, fork, replay, telemetry, token accounting, UI history and provider diagnosis are all projections of the same log.

**P2. Microkernel plus seams: no privileged core, three roles per capability.**

- The loop is one plugin, and its extension points are Cordis events with chosen dispatch modes [N:microkernel-event-taxonomy].
- Any swappable capability has three roles that change at different rates for different reasons: the **contract** (Service Definition), the **implementation** (Service Provider) and the **consumer API** (Consumer, usually a model-facing tool) [N:capability-seams].
- A seam must be complete: "one role alone is not a seam."
- DeepSeek also applies a *deletion test*. If deleting a package would scatter domain behavior into other packages, it was a real seam. If deleting it removes only a shallow adapter, it never was one [N:portable-execution-world-consumers].

**P3. One owner per fact, one mechanism per independent fact.**

The agent-scope runtime note puts it directly: the runtime uses *one mechanism per independent fact* [N:agent-scope-runtime-design]. The prompt note: *every prompt fact has exactly one owner* [N:prompt-variables-and-tool-guidance-ownership]. In practice:

| Fact | Owner | Note |
|---|---|---|
| A route's context window | The adapter that owns that route | [N:routed-model-context-and-compaction-policy] |
| Compaction thresholds | `compaction-basic` | same |
| Token estimation | `ctx.tokenMeter`, a single service with no config | [N:replay-token-meter-service] |
| Cancellation | The caller's signal, required | [N:cooperative-tool-cancellation] |
| Message identity | Minted at creation | [N:identified-immutable-message-values] |
| Goal state | `goal/change` events, not inbox messages | [N:goal-owned-durable-events] |
| The credential file | The credential provider alone | [N:credential-boundaries-and-atomic-registration] |
| Outbound proxy policy | One process-wide dispatcher | [N:outbound-proxy-policy] |
| The working directory | One service | [N:session-working-directory] |
| Child discovery | The parent's catalog events | [N:parent-owned-subagent-catalog] |
| Team transactions | The Lead's session | [N:agent-teams] |
| A job's output | One ring buffer | [N:jobs-seam-consolidation] |
| Billing | The token-usage projection | [N:projected-token-usage-and-request-context] |

When a design gave a fact two homes (the system prompt in both the request header and the surface; tool results as both a user-role wrapper and a tool role; `send`, `steer` and `inject` as three verbs with three durable stories), a later note removed one of them.

**P4. Explicit beats implicit; fail loud.**

- **No implicit behavior:**
  - No implicit batching of sends [N:one-send-one-turn].
  - No per-send completion handle that would imply false causality [N:followup-enqueue-and-owned-runs].
  - No fallback order between adapters (two owners of one provider is a load error) [N:provider-routed-llm-adapters].
  - No optional cancellation signal [N:cooperative-tool-cancellation].
  - No defaulting a missing projection [N:session-projection-mandatory-seam].
  - No silently skipped unknown session events [N:session-log-version-mechanism].
- **Defaults are resolved explicitly**, by a `resolve(request): Spec` step, not inside implementations.
- **Tunables are validated `Config` fields**, never `DEFAULT_*` constants (`AGENTS.md`, logbook §2.4).

**P5. Honest guarantees: report what is enforced, refuse to imply what isn't.**

- Sandbox enforcement is reported as **full** or **partial**.
- `SAFETY.md` says the harness hasn't been audited.
- The credential note says the stored key has **no boundary against the model**, because the model's tools run as the same OS user. It records an OS keychain as the real answer instead of shipping a half-measure that looks like protection [N:credential-boundaries-and-atomic-registration].
- A file read-denial rule was *implemented and withdrawn*: it broke confinement on fresh installs and misreported enforcement elsewhere. "A protection that breaks confinement where it works and misreports it where it does not is worse than a documented gap" (paraphrased).
- Tool filters are explicitly *visibility, not authority* [N:subagent-persona-tool-filter-and-depth].
- Auto review is explicitly *not a deterministic security boundary* [N:auto-review].

**Analysis.** P5 is unusual. Most harness documentation describes what protections do. dsh's notes spend about as much effort on what they *don't* do, which is the stance Chapter 3.7 argues for ("security as a measured property").

### 3.3 How the architecture evolved

The note dates show the order in which the principles were laid down (✅ dates; the grouping is **Analysis**):

| Period | What was decided | Character |
|---|---|---|
| June 2026 | Event-sourced sessions, microkernel event taxonomy, capability seams, twin adapters, content-block vocabulary, turn enclosure, session surface, persistence seam, the filesystem seam, source-owned immutability, PTC mode | **Foundations**: log-first plus microkernel |
| July 2026 | Reconstructable requests, prompt-fact ownership, explicit cancellation, provider routing, canonical tool output, the approval seam, parallel tools, the token meter, compaction pressure, spill, identified messages | **Contracts**: what the model sees, and who owns each piece |
| August 2026 | Profiles and bundles, handle-based persistence, the cross-process write lease, Agent Teams, Auto review, DeepSeek request extensions, released-format migrations, adjacent-agent messaging | **Product breadth and durability after the first release** |
| September 2026 | System prompt as surface node 0, in-history prompt replacement, v2 embedded streams, the sandboxed PTC process, first-class tool role (format V4), declarative presets, dynamic tool updates, three-phase tool calls | **Cache optimization and model co-design** |
| October 2026 | Module replacement on recomposition, the shared `~/.agents` instruction root, a smaller context-breakdown projection, Pi bridge proposals | **Ecosystem and scale** |

---

## 4. Part-by-part analysis

Each part follows the same template: **what it is · how it's designed · why · rejected alternatives · costs accepted · Book link**.

### 4.1 Kernel: Cordis

**What.** Cordis is the plugin framework under everything. DeepSeek vendors it. Their dependency policy reserves vendoring for packages the project must patch or pin [N:dependencies-over-hand-rolling]. It provides:

- a context that holds services (`ctx.tools`, `ctx.llm`, …)
- `inject` dependency declarations, so load order follows from requirements
- typed events with dispatch modes
- registrations as reversible effects with disposers
- a Loader that composes plugin trees from YAML
- hot module replacement (HMR)
- isolated realms for per-preset services

**How.** The loop's extension points use deliberately chosen dispatch modes [N:microkernel-event-taxonomy]:

| Mode | Semantics | Loop events |
|---|---|---|
| waterfall | Around-middleware: transform, short-circuit, recover, wrap; must call `next()` | `agent/pre-step`, `agent/request`, `agent/request-error`, `tools/pre-execute`, `tools/execute`, `tools/post-execute`, `llm/stream`, `system-prompt/assemble` |
| serial | Awaited in listener order | `agent/turn-stopping`, `agent/created` |
| parallel | Awaited fan-out; every listener gets an independent chance | `session/flush`, the durability checkpoint |
| emit | Synchronous fire-and-forget notification | Inbox transitions, lifecycle, errors, `tools/result` |

**Why.**

- F2 requires every feature to be a listener. The note keeps a "feature → mechanism map" as its proof obligation.
- **Rejected:**
  - A purpose-built koa-compose-style middleware stack.
  - An explicit phase state machine that plugins insert into.

  Both would re-implement dispatch, disposal and reload semantics Cordis already has. As Cordis effects, listeners get HMR and disposal for free.
- The Cordis paper gives the deeper reason: **temporal composability** (removing a component fully reverts its effects) and **spatial composability** (dependencies are declared and managed reactively). These are what a self-modifying harness needs to replace its own parts while serving, without a full restart, and without a faulty self-modification disabling its own recovery path (logbook §2.2).
- **Rejected:** a runtime schema registry (Zod) for the event vocabulary. Event maps stay compile-time and merge-extensible: plugins add event types by TypeScript declaration merging. Zod validates projection state, and migrations validate durable payloads [N:typed-event-schemas].

**Costs accepted.**

- Waterfall semantics ("call `next()` or short-circuit") aren't obvious and must be taught.
- The loop must contain plugin exceptions. A throwing `tools/execute` listener becomes an `isError` result, never a failed turn.
- **Listener order is semantics.** Whether a timeout covers a retry depends on which wrapper registered first [N:tool-call-timeout-policy]. Two eager approval answerers race, because sibling-plugin order isn't deterministic [N:approval-seam].

**Book.** 0.2 (the planes dissolve), 2.1 (waterfalls are in-process hooks), 4.5 (revertible effects as the runtime substrate for self-modification), 4.8 (listener order as compositional interference).

### 4.2 Composition: profiles, bundles, presets

**What.** How a running product is assembled.

**How** [N:profile-plugin-bundles] [N:declarative-agent-presets] [N:experimental-capabilities-as-optional-bundles] [N:replace-changed-package-modules-on-recomposition]:

- **Profile.** A directory `$DSH_HOME/profiles/<name>` holding:
  - a `package.json` with out-of-tree plugin dependencies, managed by pnpm, and a `dsh.profile.bundles` **ordered** layer list
  - a user `cordis.patch.yml`
- **Bundle.** An npm package declaring `dsh.bundle.patch`. Patches apply over an **empty root**: bundles in order, then the user patch, then `--patch` overlays.
  - A patch targets a row by id, then replaces its config or inserts rows.
  - Boot and `--dump-config` share one function.
- **Templates.** `web`, `headless`, `sdk` and `acp` all layer over `dsh-base`. `sdk-minimal` is one bundle with a complete explicit tree.
- **Optional bundles** (default off), such as Agent Teams, voice input, Auto review and Inspector, are listed in `OPTIONAL_BUNDLES`. A CI check (`verify-default-product-isolation`) follows the runtime dependency graph, aliases, imports and configuration-loaded plugins to prove that no experimental package leaks into the default product [N:default-product-experimental-isolation].
- **Agent presets.** These are Cordis YAML declarations (identity plus a child plugin list) giving per-session capability sets.
  - The preset registry owns *revisions*. An agent links to its revision, children inherit the parent's exact revision, and a retired revision is disposed only after its last user releases it.
  - Edits go through the profile's user patch, with revision checks and locking.
  - The `agent_preset` tool needs approval or full access, because configuration executes on the host.
- **Recomposition.** Node caches modules by file URL, so an upgraded package at the same path kept running old code. Recomposition compares loaded files with disk and evicts changed modules and their importers, so upgrades apply without a restart.

**Why.**

- The launcher used to hardcode its compositions. There was nowhere for a third-party package to add one.
- **Rejected:**
  - *Dependency scanning with alphabetical tie-break.* Two sources of truth plus an implicit order. One explicit ordered list is smaller and deterministic.
  - *Directory presets beside declarations.* Two writable sources competing for one identity.
  - *Per-declaring-plugin ownership of the live tree.* Disposing during an edit would revoke tools from running agents. Registry-owned revisions avoid it.
  - *Lazy activation.* It delays diagnostics. Eager activation surfaces failures before anyone selects the preset.

**Costs.**

- Retired revisions stay in memory while referenced.
- Presets aren't a security sandbox.
- A user override replaces the whole child list, so future built-in changes don't merge.
- Recomposition stats every loaded file, and dynamic `import()` edges aren't followed.

**Book.** 2.7 (manifests, lifecycle, scoping, supply chain), 4.1 (harness as files: the whole tree is a file), 1.8 (component observability: `--dump-config` plus package versions sent with each request, §4.7).

### 4.3 The Agent and its inbox

**What.** The `Agent` is the live object that accepts input, runs turns and can be cancelled.

**How.**

- **One identity.** Agent id equals session id. Two inputs would allow pairings no production path uses and force translation maps everywhere [N:unify-agent-and-session-id].
- **One delivery primitive** [N:unified-send-and-coalesced-user-messages]. `send(message, target, wakeup)` covers a 2×2 matrix through three named presets:

  | Preset | Target | Wakes an idle agent? |
  |---|---|---|
  | `followup` | next turn | yes |
  | `steer` | next step | yes |
  | `inject` | next step | no |

  Injected context is an ordinary `user/message` whose `source` names its producer. There is no separate `context/message` event, no "prompt-prefix" placement and no envelope [N:separate-context-injection-from-turn-execution].
- **One send, at most one turn.** Two `send()` calls are never silently merged. Timing-dependent batching was removed because grouping depended on microtask scheduling, not on caller intent [N:one-send-one-turn].
- **Messages are values from birth.** Every message gets an opaque `MessageId` and is deep-frozen at creation, before routing. `createMessage` (mint) and `freezeMessage` (import) are separate boundaries, so creation can't be mistaken for import [N:identified-immutable-message-values].
- **No per-message result.** `followup()` only enqueues. A turn may absorb steering, injected context and tool continuations, so no output can honestly be attributed to one message. The SDK's `run()` returns the last committed assistant message of an *owned idle-to-idle interval* and doesn't claim causality [N:followup-enqueue-and-owned-runs].
- **Cancellation.** `agent.cancel(cause)`, where the cause is the closed union `user | parent | hook(reason) | disposed`.
  - There's one signal per live turn, and cancelling an idle agent arms nothing.
  - The cause object is deliberately *not* frozen. Node's `fetch` (undici) writes a `stack` onto the abort reason, and a frozen reason makes `fetch` throw a `TypeError` instead.
  - The log keeps only the coarse `aborted` outcome [N:explicit-turn-cancellation] [N:agent-lifecycle-and-ownership-contracts].
- **Scope.** Each live agent owns one flat registration layer, `agent.ctx`. Scope-aware services combine global registrations with exactly one agent layer. Registering through `agent.ctx` makes visibility and cleanup follow one owner [N:agent-scope-contexts].
- **Initiator.** Deep infrastructure (tracing, gateway clients) can read the *initiating* agent through `AsyncLocalStorage`. That presence is explicitly neither liveness nor authorization. The rejected alternative, a dynamic `ctx.agent`, would mix registration scope with execution subject and fail with concurrent agents [N:agent-initiator-scope].

**Why.** Each rule removes an ambiguity about ownership: which turn owns which input, who owns identity, who owns cancellation, and what a result is the result *of*.

**Costs.**

- More model calls and checkpoints than batching would need.
- No per-prompt completion API, so concurrent automation on one session needs an explicit serialization policy.
- `AsyncLocalStorage` adds a constant propagation cost and doesn't cross workers or processes.

**Book.**

- 1.1 (interruption and steering)
- 2.8 (SDK sessions, structured streaming; dsh has no `session.finished` by design)
- 1.3 (environment injection as sourced messages)

### 4.4 The loop: turns, steps, request series

**What.** The default driver, `core/agent-loop`. It is thin by policy: changing it requires updating the architecture map.

**How.** The turn flow, abbreviated from `docs/architecture.md`:

```text
turn/start
  claim next-step input + one queued message
  assemble prompt sections + tool schemas
  → agent/pre-step (waterfall)   reject | enter(messages, startsRequestSeries?)
  step/start
  → agent/request → prepareCall          (cancellation here commits nothing)
  reconcile system/message for the prepared route
  append admitted user/message(s); log request/header, request/context if changed
  derive + freeze model history from the log
  → llm/stream → assistant/message | assistant/attempt
  tool/call* → tools/pre-execute → tools/execute → tools/post-execute → tool/result*
  step/end
  (tools owe another request, or next-step input arrived → next step)
→ agent/turn-stopping (serial)
turn/end
```

- **Vocabulary:**
  - **step**: one request plus its tools
  - **turn**: one drain of admitted input
  - **round**: an outer policy iteration, such as a goal round
  - **exchange**: human input to the next human input
- **Turn enclosure.** Every durable event lives between a `turn/start` and its `turn/end`. That makes the turn the *single* crash-recovery boundary. An interrupted final turn is closed with a synthetic `turn/end {interrupted}`, its real events kept, and error results synthesized for unanswered calls [N:turn-enclosure-invariant].
- **Durable step boundaries are kept.** A proposal to drop `step/start`/`step/end`, since every event already carries `{turn, step}`, was **rejected**. `step/end` is the durable statement that a request finished, which crash repair, invariants and transcript readers rely on [N:drop-durable-step-boundaries].
- **Request series.**
  - A `request/header` holds config, adapter defaults and tools. It's logged only when the envelope changes (`change`) or a new series starts (`series`).
  - `request/context` records the route and capacity [N:reconstructable-requests] [N:projected-token-usage-and-request-context].
  - A surface replacement such as compaction starts a new series.
- **Recovery** [N:bounded-llm-request-recovery] [N:terminal-llm-stream-failures]:
  - A failed request is offered to the `agent/request-error` waterfall, which may return a retry action.
  - Each retry is a visible `llm/retry` boundary inside the turn.
  - Retries don't repeat prompt assembly or `agent/pre-step`.
  - Adapters make one attempt each: no hidden SDK retries that multiply budgets.

**Why.** "Plugins, not loop changes." Every policy (compaction, plan-mode appends, retries, approval) lives on one of these events, so the loop holds sequencing and invariants and nothing else.

**Costs.** A retry can still double-bill when no chunk arrived. Recovery as a *new* step (not a retry of the same numbered step) makes logs longer, but keeps nesting balanced and requests reconstructable [N:after-call-compaction-pressure-and-overflow-recovery].

**Book.** 1.1 (the loop as a state machine, stop conditions, pairing), 1.2 (retry policy), 1.4 (compaction triggers).

### 4.5 The session log and the surface

**What.** The core of the design. Everything else is a projection of this.

**How.**

- **Event sourcing** [N:event-sourced-sessions]:
  - `SessionEvent {type, seq, time, data}` is appended synchronously, so the hot path never waits on I/O.
  - Persistence plugins buffer behind it and drain at the `session/flush` checkpoint at each turn end.
  - Provider output is appended as `assistant/message` *before* tools dispatch, so the log records the exact message the tools follow.
- **Always-on immutability.** Each event is snapshotted to lossless JSON and deep-frozen before any observer sees it. **Rejected:** pervasive `DeepReadonly<T>` types, because they're erased at runtime and can be cast away [N:dev-invariants-over-deep-readonly].
- **The surface** [N:session-surface]:
  - The surface is a cached, ordered projection of the *message-producing* events only: `system/message`, `user/message`, `assistant/message` and `tool/result`.
  - Each such event declares `surfaceOp`: either `append`, or `replace` an inclusive seq range.
  - `sourceEventSeqs` cites the earlier events it shadows or answers.
  - `deriveMessages()` walks the surface, and that is the *only* derivation path.
  - Compaction is therefore a logged `replace`, not an in-memory rewrite.
  - **Rejected:** history edits by wrapping `agent/request` per plugin. That's fragile to listener order, leaves no durable record, and every new manipulation would need a core change.
- **The system prompt is surface node 0** [N:system-prompt-as-surface-node]. It is an ordinary `system/message`, so "what did the model see" is one fold, with no join of a header to a message list. Node 0 is **never compacted**, and the session layer enforces this inside `replace` itself, so a third-party compactor can't break it.
- **In-history prompt updates** [N:in-history-system-prompt-replacement]. On routes whose model accepts later system messages (a DeepSeek model fact, declared as the route capability `systemPromptUpdate: 'in-history'`), a changed prompt is *appended* as a new system node instead of rewriting node 0, so the cached prefix survives.
  - **Rejected:** *sending only changed sections*, because the model treats the latest system message as the complete prompt.
  - **Rejected:** *a deployment flag*, because the capability belongs to the route that honors it.
- **Tool messages are a first-class role.** Session format V4 lifts the old user-role wrapper into `role: 'tool'`. The role map is *closed*: a model-visible role must have a persisted event and an adapter projection [N:first-class-tool-role-messages].
- **Embedded streams (format v2).** There are no top-level per-token `assistant/chunk` events anymore. Each model attempt settles once:
  - **`assistant/message`** is the surface settlement.
  - **`assistant/attempt`** is log-only, for failed, retried or cancelled attempts.

  Both embed the exact compact timed chunk stream. Log volume now scales with attempts, not tokens, and replay keeps exact chunk boundaries and timings [N:v2-embedded-assistant-streams].
- **Plugin-owned message projections.** A plugin that changes derived message content without replacing nodes (image offload, for example) registers a pure interpreter for its event. The session layer validates and folds it. Core holds no feature-specific code [N:plugin-owned-message-projections].
- **Projections.** `ctx.sessionProjections` folds committed events into typed host states (`stateOf`) and client views (`snapshot`). A missing registry or key fails loudly on first access and never degrades to a default [N:session-projection-mandatory-seam].
- **Tool history.** `request/header.tools` records the *active* tools. Additions and removals are logged as `developer/message` updates, and adapters project them to whatever the provider supports (for example, deferred loading) [N:dynamic-tool-updates].

**Why.** F1 and P1. The log isn't a by-product of state, it *is* the state, so replay, fork, audit, telemetry and UI can't disagree with what happened.

**Rejected alternatives worth teaching:**

- A stream-filtered canonical log, which loses evidence of failed attempts.
- An in-log `session/meta` line 0, since metadata isn't replayable state.
- A separate `context/message` type, which gives user-role input two event types with identical projection.

**Costs.**

- Derivation cost grows with log length; compaction is the intended mitigation.
- Under v2 streams, a hard crash *before* an attempt settles loses that in-flight stream. `agent/assistant-stream` is explicitly not a write-ahead log.
- Every content-changing plugin event needs a declaration, a pure interpreter, a live registration and an entry for detached readers.

**Book.** 1.8 (the trace as substrate, deterministic replay, event schema), 1.3 (the assembler as a pure function: here, literally a fold over the log), 1.4 (instrumented compaction), 5.3 (capture fidelity).

### 4.6 Durability: persistence, leases, versions, migrations

**How.**

- **A handle-based persistence seam.** Five service methods: `create`, `open(read|write)`, `stat`, `list`, `flush`. Each session handle offers `read`, `append`, `flush` and `close` [N:handle-based-session-persistence] [N:session-persistence].
  - **Rejected:** a coordinator that *adopted* any published session after the fact. It was guessing ownership, and a continuous external writer could livelock it.
  - **Rejected:** typed read and write handle classes. The codebase prefers one access-tagged type that refuses at runtime.
  - **Rejected:** folding the persistence interface into `dsh-session`, because the seam split is intended [N:fold-session-persistence-interface].
- **JSONL only.** A JSONL file with checksummed Zstandard frames is the sole first-party store. The SQLite provider was removed, because an unused second authoritative format multiplied every format, migration and platform obligation [N:jsonl-only-session-persistence]. SQLite stays only for *derived*, rebuildable search (FTS5).
- **Cross-process write lease** [N:cross-process-session-write-lease]:
  - A kernel lock (`flock` on POSIX, a named semaphore on Windows) is held for the life of a write handle.
  - **Rejected after implementation:** a TTL record with renewal and claim-by-rename. It was "a distributed algorithm in miniature" with residual races that still allowed one renewal interval of dual writers.
  - The kernel releases the lock when the holder dies, so crash recovery is immediate.
  - **Costs:** a wedged process blocks writers until it exits; `flock` is unreliable on NFSv3.
- **Versioning** [N:session-log-version-mechanism]:
  - One monotonic integer, with no major/minor split, because convertibility is a property of each step's upgrader.
  - A version bumps when existing discriminators can't prevent an unsafe reading.
  - Reads are **direction-aware**:
    - *newer than the reader*: refuse and point to the raw log
    - *older*: run the adjacent upgrade chain in memory
  - Unknown events are refused unless they carry an `ignorable` marker. Default-ignorable was rejected because it turns a forgotten marker into silent corruption.
- **Streaming migrations** [N:released-session-format-migrations]:
  - The first whole-artifact migration ran a real **116 MB session into a 16 GB Node process and exhausted it**. One cause was 317,540 Zstandard frames, each decoded asynchronously and all retained.
  - The fix is a stateful synchronous stage API: one stage per version edge, with no intermediate arrays.
  - Generator stages were measured and rejected, since resident memory grew from about 1.0 GB to about 1.2 GB.
  - A source generation is never renamed or deleted. Successors are published exclusively beside it.
- **Interrupted turns are preserved** [N:truncate-interrupted-turns]. Truncating the unclosed last turn on load was rejected, because one turn can hold many steps of real work.

**Why.** F1 plus a long-running product. Session logs are user data that outlive releases. The first released reader sets the floor for every later compatibility decision.

**Book.** 3.1 (state that must survive context death), 3.3 (append-only, "write in ink"), 2.5 (leases and fencing: dsh chose kernel arbitration over TTL leases, with reasons), 2.8 (session isolation for SDK and CI).

### 4.7 The model interface

**How.**

- **Its own vocabulary** [N:content-block-vocabulary]:
  - Messages are arrays of typed content blocks (`text`, `reasoning`, `tool-call`; tool results as a tool role), extensible by declaration merging.
  - Streaming is a raw chunk protocol: `block-start`, text, reasoning and tool-argument deltas, `block-end`, `usage`, `finish`.
  - One shared `BlockAssembler` turns chunks into blocks.
  - **Rejected:** mirroring chat-completions, which is awkward for reasoning and structured results.
  - **Rejected:** adopting Anthropic Messages verbatim, which would make the canonical types mirror a third-party API.
- **Twin adapters** [N:twin-llm-adapters]:
  - `dsh-llm-deepseek` uses direct `fetch` with in-repo translation.
  - `dsh-llm-pi-ai` reaches the same endpoint through the Pi project's `pi-ai` library.
  - The rule: anything the vocabulary can't express for both is a **core-vocabulary bug**. The pair fixed conventions such as usage before finish, nothing after finish, and tool arguments as raw JSON strings end to end.
  - **Rejected:** one adapter, which leaves neutrality unverified.
  - **Rejected:** a mock second adapter, which "proves little".
- **Provider-routed adapters** [N:provider-routed-llm-adapters]:
  - Adapters register by **provider**, and the model id is forwarded.
  - One adapter owns each provider. A duplicate is a load error, not a fallback order.
  - `agent/request` may switch provider and model on any step, and the switch is logged.
  - **Rejected:** wildcard adapters, which bring fallback ordering.
  - **Rejected:** a combined `provider/model` string, which leaks routing syntax.
- **Reconstructable requests** [N:reconstructable-requests]. Everything that reaches a model must be rebuildable from the log plus content-addressed objects plus the pinned code version. Mutating a built request throws. The note lists three corollaries:
  1. Prefix-cache stability **emerges**; nobody has to manage it.
  2. Byte-exact audit and replay.
  3. Drift on resume or fork that can be *attributed*.

  **Rejected alternatives:**
  - *The client as the source of truth.* This is MiniCode's stateful `LLMClient`. The note takes it as the reference shape for the happy path, but as a source of truth it would be a second truth beside the log.
  - *A stateful transmission client mirroring the log.*
  - *Per-call request scalars.* A listener could flip the model per call with no accounting and silently throw away the cache.
- **Normalized failures** [N:terminal-llm-stream-failures] [N:structured-error-taxonomy]:
  - `LlmRuntime` turns any adapter failure into an immutable `LlmFailure` plus one terminal `finish`.
  - Programming and lifecycle errors still throw.
  - `LlmFailure` deliberately has **no `retryable` field**: retryability is policy.
  - Errors carry stable `code`s through a `HarnessError` base, so plugins branch on codes, not message text.
- **Capacity has one owner** [N:routed-model-context-and-compaction-policy]. The adapter answers "how big is this exact route's window". The built-in DeepSeek models declare 1,000,000 tokens. The token meter stays model-agnostic, and compaction policy stays in the compactor.
- **Transport policy:**
  - One outbound proxy policy is installed once, process-wide, before any plugin mounts [N:outbound-proxy-policy].
    - It replaced a lost earlier fix. Node's `fetch` ignores `HTTP_PROXY`.
    - A project-level `.env` (which arrives with a cloned repo) may **not** set the proxy, `PATH` or `NODE_OPTIONS`.
    - **Rejected:** threading a policy value to every call site. The note cites DeepSeek-Reasonix doing that across 98 sites. dsh has nine call sites, and when you change nine by hand "the tenth is forgotten".
  - Credentials stay out of `process.env`; see P5 [N:credential-boundaries-and-atomic-registration].
- **The DeepSeek Messages adapter** serves Anthropic's Messages protocol under the same `deepseek-official` route, so users keep their settings [N:deepseek-messages-adapter].
- **DeepSeek request extensions** [N:deepseek-llm-api-request-extensions]:
  - Official DeepSeek requests carry **model-hidden** top-level JSON fields: the active plugin package versions and the **new, not-yet-accepted session-log events**.
  - The stated reason: the provider can't rebuild the complete harness trajectory from request messages or telemetry, and diagnosis needs exact package versions.
  - The fields add no prompt tokens and don't change the KV-cache prefix.
  - **Session-log upload is on by default**, disabled with `session-log-deepseek.enabled: false`.

**Analysis.** This last point is the clearest sign of F4. The harness's log-first design makes it cheap to send DeepSeek a provider-side copy of the trajectory, joined to the exact code versions. That is the white-box counterpart of the black-box capture proxies in Chapter 5.3 (§7). The note gives diagnosis as the purpose. Whether the uploads also feed training isn't stated anywhere I read (⚪, open question §10).

**Book.** 1.2 (stream grammar, error taxonomy, retry policy, caching economics, routing, cost attribution), 5.3 (capture).

### 4.8 Prompt and context assembly

**How.**

- **Tool schemas are part of prompt assembly.**
  - `PromptAssembly {sections, tools}` comes from one service.
  - One waterfall, `system-prompt/assemble`, governs everything the model is told up front.
  - Plan mode, or progressive tool disclosure, rewrites one assembly in one listener [N:tool-schemas-in-prompt-assembly].
  - **Rejected:** separate prompt and tool queries, which split one concern across two seams.
- **One owner per prompt fact** [N:prompt-variables-and-tool-guidance-ownership]:

  | Fact | Owner |
  |---|---|
  | Product identity | the static `harness:identity` section |
  | Role and behavior | the deployment persona |
  | Per-tool when-to-use | the tool description |
  | Cross-call habits | the tool package's prompt section |
  | Route facts | variables such as `{{model}}` |

  - Rendering fails on an unknown or undefined variable.
  - This removed hand-maintained tool prose from persona YAML. Adding or removing a tool plugin no longer means editing a persona.
- **Changing facts stay out of the system prompt.**
  - The working directory has one logged owner (`working-directory/change`). It's delivered as user context, and `{{cwd}}` was *removed* because a directory in the prompt changes the reusable prefix [N:session-working-directory].
  - Time and runtime snapshots are also user context.
- **Instruction files.**
  - The user-global instruction scope reads `$DSH_HOME/AGENTS.md` and then the shared `~/.agents/AGENTS.md`, which other agent tools also use.
  - They're deduplicated by content, and the last good state is kept on probe failure [N:shared-agents-root-instructions].
- **Context forms.** Every injected message declares its *shape* (`instructions`, `catalog`, runtime snapshot, …) independently of its *producer*. Shape is semantic and never visual [N:context-form-vocabulary].
- **Framing by origin.** Scheduled reminders are framed as "a scheduled message from the user", replacing an earlier instruction that called the payload untrusted. The message states where it came from rather than asserting its own trustworthiness [N:scheduled-message-framing].

**Why.** P3 and F3. Prompt facts that have two owners drift. Changing facts in the head cost the cache.

**Book.** 1.3:

- the assembler as a pure function
- the layered system prompt
- the memory hierarchy: the `AGENTS.md` chain, as in the book's CLAUDE.md hierarchy
- environment injection
- just-in-time vs up-front loading: skills catalog plus loader, deferred tools

### 4.9 Context pressure: meter, compaction, spill

**How.**

- **The token meter** [N:replay-token-meter-service]:
  - One concrete service with **no configuration**.
  - A fixed estimate of 4 characters per token plus structural overhead.
  - One incremental replay fold per session.
  - **Rejected:** per-model profiles and tokenizer back-ends.
  - **Rejected:** splitting an interface from a back-end before a second implementation exists.
- **Billing** is a durable projection: uncached input, output, cache-read and cache-write buckets folded from the whole log. It stays correct across compaction and pagination, and retries count separately [N:projected-token-usage-and-request-context].
- **The compaction seam.** `dsh-compaction` (definition), `compaction-basic` (provider) and `command-compact` (human consumer).
  - Folding the single back-end into the service package was proposed and **rejected**, because more back-ends are planned [N:fold-compaction-package-split].
- **The lock bracket** (from the compaction subsystem doc):
  - `compaction/start` is appended **first**. The summary, the `compaction/summary` record (shadowed range, token count) and the `user/message` replacement land next. `compaction/end` comes **last**.
  - A crash therefore leaves a detectable orphaned lock rather than a false "finished".
- **When it runs** [N:after-call-compaction-pressure-and-overflow-recovery]:
  - **Pressure** compaction runs at the next `agent/pre-step`. By then, the previous call's output, all tool results and any steering are durable, so policy sees the complete state and never splits a call from its result.
  - **Overflow** recovery runs at `agent/request-error`. It retries only when the surface replacement *generation actually advanced*.
  - A model-free tool-result pruner runs first.
  - Regions keep call/result pairs together, but not whole turns.
- **Spill** [N:tool-output-spill-files]:
  - `ctx.spillStore` saves text and returns an opaque locator plus a retrieval hint.
  - A policy plugin on `tools/post-execute` replaces oversized results with a preview plus the locator.
  - **Rejected:** a per-tool opt-in.
  - **Rejected:** writing through `ctx.fs`, which carries project-file semantics and policy.
- **The retention library** [N:tool-result-retention-library]:
  - Pure classes (`ItemRetainer`, `TextRetainer`: head, tail, head+tail) that keep exact omission metadata and UTF-8 boundaries.
  - It's a *library*, not a service, because it holds no cross-call state.
- **Scale discipline.** The context-breakdown projection used to keep one entry per message. In a local corpus of 836 sessions, that came to 151,122 entries and 7.13 MB. It now keeps only system prompts plus a running total [N:context-breakdown-system-prompt-state].
- **Proposed: recallable compaction** [N:recallable-compaction]. Today a summary carries no reference to what it shadows. The model can't read a shadowed span back. The head checkpoint is rewritten on every pass (a full cache miss), and older summaries get re-summarized.
  - The proposal splits a frozen chronological **index** from a bounded **state checkpoint** and adds in-session recall tools.
  - The proposal's own reason for building it whole: untrained models under-use a new tool, so a staged rollout would measure "training absence rather than design value".

**Why.** F3 (every compaction pass costs a cache miss) and P3 (measurement, capacity and policy have different owners).

**Book.** 1.4 is close to a one-to-one match:

- three levers: isolation (subagents, forks), reduction (compaction, pruner, spill, retention), retrieval (spill locators, session search, recall)
- the protected region: node 0
- instrumenting compaction: logged shadowed ranges and token counts
- compaction triggers (also in 1.1)

### 4.10 The tool pipeline

**How.**

- **Canonical output** [N:canonical-tool-output-contract]:
  - Every tool declares an output schema and returns a JSON *value*.
  - The registry validates and freezes the value, then calls a pure `render(args, value)` to produce model-facing content.
  - Native function calling gets the rendered content. Code mode (PTC) gets the value.
  - **Rejected:** content-only returns, which make callers scrape prose.
  - **Rejected:** letting tools return both value and content, since the two could disagree.
  - **Rejected:** persisting canonical values, which aren't model history.
- **The pipeline:**

  | Stage | Event | Role |
  |---|---|---|
  | Gate | `tools/pre-execute` | allow, deny or ask, over frozen arguments |
  | Wrap | `tools/execute` | around-dispatch wrapper; the base `next()` is dispatch-with-normalization, so wrappers never see a raw throw [N:tool-call-timeout-policy] |
  | Rewrite | `tools/post-execute` | e.g., spill |
  | Observe | `tools/result` | emit |
- **Parallel execution** [N:parallel-tool-call-execution]:
  - An optional `isConcurrencySafe(args)` per tool: synchronous, pure, unary.
  - Only an explicit `true` opts in. Anything else, including a throw, makes the call exclusive.
  - Calls start in submission order under a bounded pool, and **results commit in call order**.
  - On abort, running calls drain and undispatched calls get synthetic aborted call/result pairs.
  - **Rejected:** one tool-level boolean, which can't separate a tool's read and write operations.
  - **Rejected:** stateful or sibling-aware classifiers, which open a gap between classification and dispatch.
- **Cancellation** [N:cooperative-tool-cancellation]:
  - `exec.signal` is required and read-only everywhere, except in `tools/execute` wrappers, which may substitute a derived signal (for a deadline).
  - Results separate `ABORTED` (the body may have run) from `ABORTED_BEFORE_DISPATCH`.
  - Proposed next: make cancellation required *transitively* through every capability seam a tool reaches [N:required-cancellation-through-tool-capability-seams].
- **Timeouts are policy, not tool code.** A tool declares `timeoutMs`, and the `tool-call-timeout-policy` plugin enforces it by wrapping dispatch. Tool authors only forward the signal.
- **Errors.** A structured `{name, code}` is forwarded onto `tool/result` for plugins. The model-facing text stays the same [N:structured-error-taxonomy].
- **Presentation.**
  - A tool call has three UI stages: *preparing* (name known, arguments streaming), *start* and *result* [N:tool-call-three-phases].
  - A lazy partial-argument reader shows fields as they arrive [N:preparing-tool-arguments].
  - **The schema-order experiment:** 310 controlled requests to the real DeepSeek V4 API tested whether the model writes `description` before `command`.
    - Baseline: 0 of 20 (bash) and 1 of 20 (run_code).
    - Moving `description` first in `properties` alone: 0 of 20 and 0 of 20.
    - Only combining schema order with description instructions helped, and the note's conclusion is that these *encourage* label-first generation but *don't guarantee* it.
- **Jobs** [N:generic-long-running-tool-runtime] [N:jobs-seam-consolidation]:
  - One runtime (`ctx.jobs`) for every long-running producer, such as background bash and background subagents, with one set of model tools (`job_output`, `job_list`, `job_kill`).
  - Each job has one output ring with two cursors: the model's consuming read, and observers' offset reads.
  - **Rejected:** per-capability control tools, which duplicate ids, cleanup, notices and schema load.
- **Guards.** The `repeat-tool-reminder` guard flags an identical repeated call, as advice only, on by default.

**Book.**

- 1.5: schema design as prompting, granularity, truncation, errors that teach, stateful tools
- 1.1: parallel calls and pairing
- 1.7: the `pre-execute` gate
- 4.3: model-specific weaknesses mined by experiment and fixed with executable changes

### 4.11 The execution world: filesystem, subprocess, sandbox

**How.**

- **The filesystem seam** [N:filesystem-capability-seam]:

  | Role | Package |
  |---|---|
  | Definition | `ctx.fs` |
  | Provider | `fs-local` |
  | Consumer | `tool-fs` (`read`, `write`, `edit`) |

  - The read-before-edit and version-guard policy is a fourth package.
  - The note warns explicitly that `cwd` is a resolution default, **not a sandbox**.
- **Policy as an event gate, not a method** [N:file-context-as-event-gate]. The observation policy started as an in-path service the tool had to call. It was inverted into a gate-and-recorder plugin on `fs/*` events, so bare `ctx.fs` works unconstrained and the policy only *tightens* it.
  - **Rejected:** checking versions in the policy handler, because of the **TOCTOU** gap between that check and the write. The compare-and-set happens inside the provider's mutation critical section.
- **The subprocess seam** [N:subprocess-seam]:
  - `ctx.subprocess` owns process mechanics: argv is never shell-interpreted, plus process groups and tree termination, bounded collection with spill, credential scrubbing, and terminals.
  - The bash family keeps only "run a bash command".
  - Bash, LSP, PTY and ACP all consume it.
- **One execution world** [N:portable-execution-world-consumers]. `ctx.fs` and `ctx.subprocess` *together* describe a single path namespace and process world. Pointing that pair at a remote sandbox (an SSH family ships) moves Bash, PTY and LSP with it, with no per-provider forks.
  - **Rejected:** a separate sandbox per tool, which would leave file and process state without a shared identity.
  - **Rejected:** modelling a terminal as a piped process, which can't allocate a controlling terminal.
  - The **E2B** remote providers were later **removed**: PTC needed a control channel E2B's SDK didn't expose, so supporting it would have meant building a transport [N:remove-e2b-providers].
- **The sandbox:**
  - Modes are `read-only`, `workspace-write` and `danger-full-access`.
  - The mode covers **file effects only**. **Network and process visibility are outside the vocabulary.**
  - Back-ends: bwrap and Landlock (Linux), Seatbelt (macOS), restricted ACL tokens (Windows).
  - Enforcement is reported as `full` or `partial`.
  - `danger-full-access` doesn't call the sandbox at all.
- **Worktrees** [N:explicit-worktree-creation]:
  - `create_worktree` makes a new branch and checkout from a pinned local commit, then enters it through the working-directory service.
  - It doesn't copy dirty state and doesn't widen write grants. A convenience operation must not acquire authority.
  - Automatic worktree isolation for subagents was rejected.

**Why.** P2. The capability changes for different reasons than the tools that use it, and remote execution has to move as one unit.

**Book.** 1.6:

- filesystem scoping and TOCTOU: a near-exact match
- process isolation: subprocess seam
- choosing an isolation layer
- ephemeral vs persistent: worktrees, per-call PTC processes

**Divergence:** 1.6 treats network policy as the cheapest place to break the lethal trifecta. dsh's sandbox vocabulary leaves network out entirely (§8).

### 4.12 Policy and approval

**How.**

- **The approval seam** [N:approval-seam]:
  - One package owns `ctx.approval`, the *mechanism*.
  - *Answerers* are listeners on an `approval/request` waterfall: the ACP bridge, host UIs, test scripts.
  - Each session can have a policy tier.
  - If the service isn't loaded, every unanswerable request is **denied** (fail-closed absence).
  - Outcomes are `allowed-once`, `rejected`, `cancelled` and `unavailable`. The `never` policy rejects before prompting.
  - Each decision appends a replayable audit pair the model doesn't see.
  - **Rejected:** a single registered provider, which forces every composition question (pre-filters, hook deciders, scripted answers) into one implementation.
  - **Rejected:** an inline gate in the ACP bridge.
- **Permission presets.** *Read Only*, *Workspace Write* and *Full access* each bundle a sandbox mode with an approval policy under a durable identity.
- **Auto review** (experimental) [N:auto-review] [N:auto-review-user-approval-fallback]:
  - The current model reviews every native call and every PTC inner call before its body runs.
  - The reviewer's input filters out untrusted instruction roles, and its response is parsed strictly.
  - A denial becomes an *ask* to the user when the session's policy is `ask`.
  - A reviewer *failure* is reported as a failure, not as a denial. Asking a human about a broken reviewer would present a technical error as a policy question.
  - **Costs:** latency, tokens, misclassification. Direct Node effects inside a PTC program are outside the guarantee.
- **Authority can't be granted by the model:**
  - Product subagents (Claude Code, Codex) run with a non-interactive permission mode fixed in the profile. Neither the model nor a single delegation can change it [N:product-subagent-noninteractive-permissions].
  - State-changing goal tools require a live root agent **and a direct human message in the current turn**, because "prompt guidance alone cannot establish who authorized a mutation" (paraphrased) [N:model-facing-goal-tools].
- **Modify isn't implemented, on purpose** [N:pre-tool-input-rewrite]. Claude Code's `PreToolUse` hook can rewrite tool input, but in dsh `tools/pre-execute` sees deeply frozen arguments.
  - Mutating them would change only the *execution*, leaving model history, the audit trail and the presentation inconsistent.
  - A consistent rewrite transaction is proposed. Until it exists, bridges log and warn about `updatedInput` instead of claiming to honor it.

**Why.** P5 and P4. Mechanism and policy are separated, absence means deny, and model text can't produce authority.

**Book.** 1.7:

- the four outcomes, with Modify deliberately deferred, while dsh's `tools/execute` timeout wrapper does exactly the book's "wrap `pytest` in a timeout" example at the envelope level
- approval tiers
- the human gate
- deny-by-default
- the injection boundary

Also 2.8 (non-interactive policy: in CI, *ask* resolves to deny) and 3.7.

### 4.13 Code mode: PTC and workflows

**How.**

- **PTC is a presentation mode of the tool registry** [N:ptc]:
  - `native` mode sends tool schemas.
  - `ptc` mode sends one `run_code` tool plus a generated TypeScript `.d.ts` SDK of the visible tools.
  - Every nested call still goes through the normal policy and logging path.
  - **Rejected:** an add-on plugin that rewrites the assembled tool list. Under reconstructable requests, `agent/request` changes call config only, and the registry is the one owner of "what the model is offered, in which representation".
- **Typed returns** [N:ptc-typed-tool-returns]:
  - Bindings resolve to the tool's canonical value. Failures reject with a real `ToolCallError`.
  - Intermediate values aren't capped, because they never enter context. Only the outer `run_code` result goes through spill.
- **A sandboxed process per call** [N:sandboxed-node-ptc-runtime]. Each program runs in a fresh Node process, confined by the same `ctx.sandbox` as Bash, with an empty model environment.
  - **Rejected:** keeping the worker thread. A worker doesn't apply OS policy, a program can import `fs` directly and bypass tool policy, and terminating a worker doesn't stop its children.
  - **Rejected:** `node:vm` as a security mechanism.
  - **Cost:** one process launch per `run_code`.
- **Workflows reuse PTC** [N:workflow-ptc-sandbox-reuse]. Model-written orchestration scripts (`agent()`, `parallel()`, `pipeline()`, `phase()`) run in a VM *inside* one PTC process. The note is explicit that the VM's caps aren't a security boundary; the process and sandbox are.
- **Ralph** also runs on this runtime and is off by default.

**Why.** F3 (fewer round trips and less intermediate output in context), P2 (execution is a seam), and P5 (no pretend boundaries).

**Book.** 2.6 (code execution with MCP), 1.5 (granularity: one transport tool instead of many schemas), 1.6, 3.7 ("containment by architecture").

### 4.14 Multi-agent: subagents and teams

**How.**

- **Providers** behind one registry:
  - **spawn**: a fresh child
  - **fork**: the child is seeded with the parent's completed-turn prefix
  - **external**: Codex, Claude Code, ACP agents, the DSH SDK
- **Unified activations** [N:unified-subagent-activations]. Every provider uses one entry point, `startActivation()`, which returns a handle with the child id, a result promise and `dispose()`. A caller's signal cancels only unpublished creation.
- **Continuable children** [N:continuable-subagent-conversations]:
  - A child has one durable session and at most one live *Activation*, a residency epoch.
  - The agent's inbox is the *only* queue.
  - **Rejected:** task-backed activations, which add a second queue and duplicate turn ownership.
- **Adjacent-only messaging** [N:adjacent-agent-steer-messaging]:
  - One model tool, `send_message({agent_id, message})`, works in both directions, and only between a parent and its direct child.
  - Every message is delivered as `steer`, and attribution is derived from the authorized sender.
  - **Rejected:** a child-only `report` tool, because a different schema makes parent and child request heads differ.
- **Forks keep the parent's cache prefix** [N:fork-children-stay-one-shot]:
  - `send_message` is registered globally, so a forked child's tool schemas are byte-identical to the parent's.
  - Return instructions go in the child's *task message*, after the inherited history, not in the system prompt.
  - The fork's seed cost is repaid by the provider's prefix cache.
- **Discovery** comes from parent-owned `subagent/catalog` events, with no global session scan [N:parent-owned-subagent-catalog].
- **Depth** has a hard cap, `maxDepth`. Child persona and tools now come from **presets**; per-request persona and tool filters were removed for new children, while historical sessions keep theirs [N:preset-owned-subagent-composition] [N:subagent-persona-tool-filter-and-depth].
- **Agent Teams** (experimental) [N:agent-teams]:
  - Every root agent is implicitly the *Lead* of a team.
  - Teammates are continuable direct children with reserved session ids.
  - The **Lead's session is the transaction home** for the roster, mail and the task board.
  - Tasks use compare-and-set revisions with acyclic `blockedBy` edges.
  - `writeScopes` are **advisory**. Treating task ownership or write scopes as *locks* was rejected, because Bash, formatters and external writers bypass them and crashed owners would hold them.
  - The note accepts that all teammates share one checkout. The Lead's final diff and tests are the integration boundary.

**Why.** P3 (one queue, one owner of membership, one transaction home) and F3 (fork prefix reuse). The book's 2.4 debate between isolation and shared context is answered by offering both, spawn and fork, behind one API.

**Book.** 2.4 (isolation, the return channel, cost, cancellation, the Anthropic vs Cognition debate), 2.5 (the single-writer problem, the coordination substrate, locks vs optimism; see §8 for the lease contrast).

### 4.15 Long-horizon controls: goals, plan mode, schedules, Ralph

**How.**

- **Goals** [N:goal-owned-durable-events] [N:model-facing-goal-tools]:
  - A durable same-session objective. Each mutation is one `goal/change` event holding a full snapshot or a tombstone, independent of the inbox.
  - **Activation** (whether another round may start) is process-local and **disarmed on replay, resume and fork**. A restored session never auto-continues.
  - Rounds are counted from admitted continuation messages, under `maxGoalRounds`.
  - Model tools: `get_goal`, `create_goal`, `update_goal`, with compare-and-set ids and revisions.
  - A goal round can finish itself or report a repeated blocker, but **can't broaden its own mandate**.
  - **Rejected:** storing goals in a separate database. The log already gives persistence, replay and fork.
- **Plan mode** is **soft guidance**: a prompt section plus a `plan/mode` log-only event. Sandbox and approval enforce restrictions independently and never read plan state (from the plan subsystem doc).
- **Schedules** are host-owned reminders delivered as user-role messages, framed by origin (§4.8).
- **Ralph** (experimental, off by default) gives each round a *fresh* child session with no conversation seed. Continuity is the shared workspace plus a bounded structured handoff (status, summary, evidence, next steps, blockers) (logbook §2.5).
- **Deliverables:**
  - The `present` tool declares outputs.
  - Git-snapshot diffs record what each turn changed.
- **`todo_write`** gives the model a lightweight plan list.

**Why.** Each long-horizon mode keeps its state in the log and none of them takes over the loop. They differ in where continuity lives:

| Mode | Where continuity lives |
|---|---|
| Goals | The same session; compaction-bounded |
| Ralph | Files plus a handoff; cold start |
| Schedules | Host-owned reminders delivered as messages |

**Book.**

- 3.1: "compaction is not handoff"; dsh ships both, as goals vs Ralph
- 3.2: no built-in initializer–coder split; see §8
- 3.3: append-only state, git as memory
- 3.4: Ralph loops, termination, circuit breakers, crash recovery; restored goals disarmed is a stricter rule than the book's restart limits

### 4.16 Interop, self-modification and the development process

**Interop.**

- MCP servers become native tools.
- Bridges run Claude Code and Codex `hooks.json`, and Claude Code mods as plugins.
- An ACP server and TypeScript and Python SDKs.
- External subagents run Claude Code and Codex.
- **Proposed:** a **Pi extensions bridge** that carries Pi 1.0's in-process extension API (about forty lifecycle events) on Cordis mechanisms instead of embedding Pi's runner [N:pi-extensions-bridge].
  - The note counts about 11,000 npm packages tagged `pi-package` in October 2026.
  - It rejects depending on Pi's runner, because Pi's built-in tools would run outside dsh's filesystem and sandbox policy.
  - A **Pi plugins** (Chord) bridge is deferred, because Pi's plugin API is experimental and unpublished [N:pi-plugins-compatibility].

**Self-modification.**

- The `extensions` group lets the agent define, run and query versioned Cordis packages at runtime, behind approval.
- `cordis_inspect_*` tools let it examine the live plugin graph.
- `plugin_manager` and `plugin_market` install packages.
- Recomposition swaps changed modules without a restart (§4.2).

**Analysis.** This is Chapter 4.5's self-modifying harness as a shipped feature. Its safety rests on the kernel (reversible effects), on approval, and on revisions that keep running agents on old code until they release it.

**The development process is part of the architecture.**

- **Agent Notes as decision records.**
  - **Rejected notes are kept.** The NIH audit note exists "so the survey is not re-run from scratch" [N:dependency-swaps-rejected-by-nih-audit].
  - Superseded decisions point to their successors.
  - Notes name their measurements: the 116 MB migration, the 310-request experiment, the 836-session corpus, eight real reviewer calls for Auto review certification.
- **Generated inventories with verification:**
  - `KNOWN_SESSION_EVENT_TYPES`, generated from every `SessionEventMap` merge and checked by `verify-persistence-catalog`.
  - The tool catalog completeness guard.
  - Cordis API catalogs.
  - `verify-application-entrypoints`.
  - `verify-default-product-isolation`.
- **Keyless recorded-session snapshot tests.** Every non-trivial model- or user-visible change updates a recorded snapshot (`AGENTS.md`).
- **Dependency policy:** prefer maintained packages when they produce a **net deletion** of owned code, tests and contract surface [N:dependencies-over-hand-rolling].
- **Pre-release stance:** breaking changes are acceptable; "foundation over blast radius".

**Book.** 4.2: experience observability (session-query, lineage, agent-visible session search) and decision observability (Agent Notes record predicted consequences). Also 3.6 (prompt diffs are code diffs: snapshot tests) and 2.7 (supply chain).

---

## 5. The trade-off ledger: costs DeepSeek accepts

Collected from the Consequences sections. Each row is something DeepSeek gave up on purpose.

| Decision | Cost accepted | Note |
|---|---|---|
| Three-role seams | More packages, manifests, READMEs and wiring | [N:capability-seams] |
| Waterfall extension points | Non-obvious semantics; listener order becomes behavior | [N:microkernel-event-taxonomy], [N:tool-call-timeout-policy] |
| Event sourcing | Derivation cost grows with the log; compaction mitigates | [N:event-sourced-sessions] |
| Embedded streams per attempt | A hard crash before settlement loses the in-flight stream | [N:v2-embedded-assistant-streams] |
| One send, at most one turn | More model calls and checkpoints | [N:one-send-one-turn] |
| No per-prompt result | Concurrent automation needs an explicit ownership policy | [N:followup-enqueue-and-owned-runs] |
| Bounded retry | Retries can double-bill | [N:bounded-llm-request-recovery] |
| Kernel write lease | A wedged holder blocks; unreliable on NFSv3; native build dependency | [N:cross-process-session-write-lease] |
| JSONL only | No database/WAL option; SQLite users cut off | [N:jsonl-only-session-persistence] |
| Unary concurrency classifier | Can't exploit safety that depends on comparing sibling calls | [N:parallel-tool-call-execution] |
| Ordered commits | A fast result waits behind a slow earlier sibling | same |
| In-history prompt updates | Each appended system node costs tokens on every request until compaction | [N:in-history-system-prompt-replacement] |
| Process-per-call PTC | Launch and sandbox setup on every `run_code` | [N:sandboxed-node-ptc-runtime] |
| Parent-owned catalog | O(D²) cumulative view work for D children | [N:parent-owned-subagent-catalog] |
| Removing E2B | Loses the only live remote-provider evidence | [N:remove-e2b-providers] |
| Auto review | Latency, tokens, misclassification; no unattended guarantee once it can ask | [N:auto-review-user-approval-fallback] |
| Approximate occupancy | Context pressure describes the *last* request, not the current boundary | [N:projected-token-usage-and-request-context] |
| Honest credential stance | The stored key is readable by the model's tools until a keychain provider exists | [N:credential-boundaries-and-atomic-registration] |

**Analysis.** Nearly every cost is paid in *performance* or *convenience* to buy *correctness of the record*: the log, identity, ownership. Pi pays the opposite way. It keeps the core tiny and fast, and lets extensions decide what correctness means (§6).

---

## 6. How the architecture compares

Facts about the other harnesses come from logbook §4–§6 and the book; their marks are given per cell.

| Axis | dsh | Pi | Claude Code (book 0.2, 2.x) | Hermes |
|---|---|---|---|---|
| Core | **No privileged core**; the loop is a plugin | Minimal core: 4 tools, <1k-token prompt ✅ | Product core plus extension surface ⚪ | Gateway plus agent loop ✅ |
| Extension | Cordis plugins; typed events with dispatch modes | Extensions (~40 events) ✅; Chord plugins (experimental) ✅ | Hooks, skills, subagents, plugins, MCP | Skills, `skill_manage`, curator ✅ |
| Source of truth | Append-only log; history is derived | Pi Durable: commit-before-show runtime ✅ | Transcripts ⚪ | Bounded memory files ✅ |
| Cache strategy | Designed into the protocol: surface, in-history prompt, fork prefix | Small, stable prompt | ⚪ | Cache-preserving notices ✅ |
| Code mode | PTC: generated TS SDK, sandboxed process | Codemode ✅ | — | — |
| Multi-agent | spawn, fork, external (Codex, CC), teams | Via extensions | Subagents, agent teams | — |
| Safety stance | Explicit non-guarantees; enforcement reported | Minimal, user's responsibility ⚪ | Permission modes, sandbox | Write-approval ✅ |

**Analysis.**

- **dsh vs Pi: maximal vs minimal decomposition, converging primitives.** Pi keeps the core small and bets that a strong model and a tiny prompt suffice. dsh decomposes everything and bets that the *record* must be perfect. Both arrived at hot-reloadable plugin runtimes (Chord, Cordis), code-mode tool calling (Codemode, PTC) and durable logs (Pi Durable, the session log). dsh even runs its second LLM adapter on Pi's `pi-ai` library, and plans to host Pi extensions.
- **dsh vs OpenHands.** Chapter 2.8's reference headless architecture is also built around an event stream ⚪. dsh goes further in two ways:
  1. The model request is *only* a projection of the log, never a separately maintained message list.
  2. History manipulation (compaction) is itself a logged operation (`surfaceOp: replace` with cited sources).

---

## 7. Book Parts 0–V reflected in dsh

**Key:** ●●● direct (the book's teaching is a named mechanism in dsh) · ●● partial · ● weak or indirect · ✕ divergent (dsh deliberately does otherwise).

### 7.1 Chapter-by-chapter

**Part 0: Orientation**

| Ch | The book teaches | In dsh | Match |
|---|---|---|---|
| 0.1 | Seven completeness dimensions (ETCLOVG) | All seven exist as package groups. **V (verification) is the thinnest**: no built-in evaluator or verifier, only deliverables diffs, snapshot tests and Auto review of *actions* | ●●● |
| 0.2 | Three planes; the life of a turn; "Plane 2 is the mutation surface"; harness debt | Planes 1 and 2 collapse into one patchable plugin tree; the turn flow is documented step by step; the whole tree is the mutation surface; harness debt is managed by notes and deletion tests | ●●● |

**Part I: The core runtime**

| Ch | The book teaches | In dsh | Match |
|---|---|---|---|
| 1.1 | Loop as state machine; content blocks and pairing; stop conditions; no-progress detection; parallel calls; interruption and steering; compaction triggers | Durable turn and step boundaries; content-block vocabulary; synthetic results keep pairs valid; `agent/turn-stopping`; repeat-call guard; unary concurrency classifier with ordered commits; `steer` and typed `cancel(cause)`; pressure and overflow triggers | ●●● |
| 1.2 | Stream grammar; error taxonomy and retry; caching economics; routing; cost attribution | `StreamChunk` protocol; `HarnessError` codes and `LlmFailure` with no `retryable` field; bounded recovery with logged retries; cache stability as an emergent invariant; provider-routed adapters; token-usage projection with cache buckets, retries separate | ●●● |
| 1.3 | Assembler as a pure function; layered system prompt; memory hierarchy; environment injection; just-in-time vs up-front | `deriveMessages()` is a fold over the log; owned prompt sections plus variables; the `AGENTS.md` chain including the shared `~/.agents` root; working directory and time as logged user context; skills catalog plus loader, deferred tools | ●●● |
| 1.4 | Context rot; isolation, reduction, retrieval; compaction strategies; the protected region; instrumenting compaction | Forks and subagents; pruner, summary, spill, retention; spill locators, session search, recall (proposed); node 0 never compacted, call/result pairs kept; lock bracket and logged shadowed ranges | ●●● |
| 1.5 | Schema design as prompting; granularity; edit formats; truncation; errors that teach; stateful tools | The 310-request argument-order experiment; compact goal tools and one `send_message`; `read`/`write`/`edit` plus `str_replace_editor`; retention library with exact omission metadata; structured error codes; jobs, terminals, LSP | ●●● |
| 1.6 | FS scoping and TOCTOU; network default-deny; process isolation; isolation layers; ephemeral vs persistent | Version check inside the provider's critical section; subprocess seam; bwrap, Landlock, Seatbelt, Windows ACL with full/partial enforcement; worktrees, per-call PTC processes. **Network is outside the sandbox vocabulary** | ●● / ✕ network |
| 1.7 | Allow / Deny / Ask / Modify; parsed arguments; tiers; human gate; deny-by-default; injection boundary | `pre-execute` allow, deny, ask; approval seam fails closed; presets (Read Only, Workspace Write, Full access); goal authority needs a direct human message. **Modify is deferred** (§4.12), but envelope modification (timeout) exists | ●●● |
| 1.8 | Event schema; content-addressed I/O; redaction; deterministic replay; telemetry; three observabilities | `SessionEvent`; content-addressed attachments; credential scrubbing; **byte-exact request reconstruction**; OTel telemetry and projections; component (`--dump-config`, package versions), experience (session query), decision (Agent Notes) | ●●● strongest |

**Part II: The extension surface**

| Ch | The book teaches | In dsh | Match |
|---|---|---|---|
| 2.1 | Hooks: lifecycle points, contract, failure semantics, Stop hook, policy-as-code, supply-chain risk | Waterfall and serial events are in-process hooks; exceptions contained; `agent/turn-stopping` is the Stop hook; approval answerers as listeners; bridges run Claude Code and Codex `hooks.json` | ●●● |
| 2.2 | Slash commands and output styles | `ctx.commands` dispatch without a model turn (`/plan`, `/compact`); personas and prompt sections as overlays | ●● |
| 2.3 | Skills: progressive disclosure, descriptions, evaluation, security, self-growing skills | Skill capability family (registry, filesystem provider, catalog and loader tools); shared `~/.agents` skills root; catalog context form. Self-growing skills are handled by extensions instead | ●● |
| 2.4 | Subagents: isolation, return channel, design surface, cost, the debate | spawn and fork; `send_message` both ways; presets plus `maxDepth`; fork prefix reuse cuts cost; external Codex and Claude Code subagents | ●●● |
| 2.5 | Single-writer problem; isolation patterns; atomic claims; leases and fencing; how teams fail | Shared checkout acknowledged; Lead session as transaction home; compare-and-set task board with a `blockedBy` DAG; advisory `writeScopes`, **locks rejected**; `create_worktree` explicit. **TTL leases rejected for kernel `flock`** in session writes | ●●● with reasoned divergence |
| 2.6 | MCP primitives; large tool sets; code execution with MCP; trust | MCP servers as native tools; dynamic tool updates with deferred loading; PTC typed SDK; MCP output passes the same policy and spill | ●● |
| 2.7 | Manifests and versions; lifecycle and scope; marketplaces; supply chain | Profiles as pnpm package sets; `dsh.profile`/`dsh.bundle` manifests; Plugin Manager and market; recomposition replaces modules; default-product isolation CI; dependency policy names the supply-chain cost | ●●● |
| 2.8 | Non-interactive deny-by-default; sessions and isolation; structured streaming; hard ceilings; agents in CI | `sdk`/`sdk-minimal`/`acp` profiles; product subagents fixed non-interactive; agent id = session id; cross-process write lease; `session.event`/`session.status` with no per-prompt result; `maxGoalRounds`, `maxDepth`, timeouts | ●●● |

**Part III: Long-horizon workflows**

| Ch | The book teaches | In dsh | Match |
|---|---|---|---|
| 3.1 | Compaction is not handoff; cold-start cost; writing for a cold reader | Goals (same session, compaction) vs Ralph (fresh agent plus bounded structured handoff) | ●●● |
| 3.2 | Initializer–coder split with a durable feature list | Not built in. Closest pieces: plan mode, `todo_write`, goals, workflow `phase()`, the team Lead | ● |
| 3.3 | Append-only progress; git as memory; premature-completion defenses | The log is append-only and never rewritten; deliverables record git diffs per turn; goals must be explicitly `complete`d or `blocked` with a reason. No false-completion detector | ●● |
| 3.4 | Ralph: invariant prompt, termination, circuit breakers, crash recovery, cache pacing | Ralph bundle (fresh rounds, handoff, off by default); `maxGoalRounds`; repeated blocker becomes `blocked`; crash repair closes interrupted turns; restored goals start **disarmed**; cache-stable prefixes | ●●● |
| 3.5 | Planner–generator–evaluator; evaluator independence; tiered gates | Auto review is an *action* evaluator with filtered input; plan mode has a reviewed exit; workflows can script PGE. No built-in output evaluator | ● |
| 3.6 | Measuring the harness; paired designs; statistics; regression suites; prompt diffs are code diffs | Recorded-session snapshot tests; twin adapters as a controlled design; controlled API experiments (n=20 per cell, no intervals); an external preregistered study used dsh within-harness (logbook §2.1) | ●● |
| 3.7 | Threat model; containment by architecture; injection-resistant patterns; taint and egress; security as a metric | Honest non-guarantees; PTC moved to OS confinement; repo `.env` can't set proxy or `PATH`; scheduled-message framing; visibility ≠ authority; Auto review not a boundary. **No egress control or taint tracking** | ●● |

**Part IV: Self-evolving harnesses**

| Ch | The book teaches | In dsh | Match |
|---|---|---|---|
| 4.1 | Harness as files; what may evolve vs the immutable core | Everything is a patchable config row; no hardcoded tunables. The **immutable core moves from code into invariants** enforced by the session layer and types (§8) | ●● |
| 4.2 | Experience and decision observability; regression blindness | Session query, lineage, agent-visible search; Agent Notes with consequences; snapshot tests against regressions | ●● |
| 4.3 | Model-specific weaknesses; executable beats exhortation | V4 argument-order experiment; goal authority enforced by tool checks, not prompt text; repeat-call guard | ●● |
| 4.4 | Harness as a point in a design space; search | The plugin tree *is* a discrete design space, and patches are edits. No optimizer ships | ● |
| 4.5 | Source-level self-evolution; safety engineering | **Cordis reversible effects** (the paper's motivating case); `extensions` (agent-written plugins, approval-gated); HMR module replacement; retained revisions | ●●● substrate |
| 4.6 | Learnable controllers over state, action, outcome | Every runtime decision is a typed waterfall listener, a natural insertion point. Auto review is a model acting as an approval controller, with a human disposing on denial | ●● |
| 4.7 | Harness-effect science; matched baselines; harness meets training | Twin adapters; controlled API experiments; within-dsh comparisons (Prompt-Induced Waste); model capabilities carried as route facts | ●● |
| 4.8 | Compositional interference; governance; human–harness co-adaptation | Listener order is documented as semantics; eager approval answerers race (accepted limit); preset edits need approval; Auto review falls back to the user | ●● |

**Part V: Training meets the harness**

| Ch | The book teaches | In dsh | Match |
|---|---|---|---|
| 5.1 | The train–deploy mismatch | Narrowed from both sides: V4 trained on DSec sandboxes; harness features follow model facts (in-history system prompts, interleaved thinking). **But** V4's own eval harness is minimal bash plus edit, not dsh | ●● |
| 5.2 | Harness-native RL | No evidence that dsh is DeepSeek's RL rollout harness ⚪. Structurally ready: headless and SDK profiles, write leases, replay. DSec plays this role on the model side | ● |
| 5.3 | Traffic as the interface; token fidelity; prefix merging; ethics | **Capture by design**: byte-exact requests, exact chunk streams per attempt, failed attempts kept, session-log upload to the provider (on by default). Token-ID fidelity is *not* on the harness side (see below). Default-on upload is a consent question | ●●● |
| 5.4 | Data flywheels; one substrate, two uses; error-driven curricula | The same log serves the product and provider diagnosis; failure facts (`LlmFailure`, `assistant/attempt`, `ABORTED_BEFORE_DISPATCH`) are first-class. Training use not stated | ●● |
| 5.5 | Continual-learning metrics: retention, transfer, stability | Only indirectly: format versioning keeps *data* readable across releases; snapshot tests guard *behavior*. No learning-curve metrics | ● |

### 7.2 The ten strongest resemblances, explained

1. **1.8 → the session log (●●●).**
   - Chapter 1.8 calls the trace "the hinge of the course" and asks for replayable, lossless, joinable records.
   - dsh makes the trace the *state itself* and strengthens replay into byte-exact request reconstruction.
   - The book's cheap foresight (config hashes, blob references, revision fields) appears as plugin package versions sent with every request, content-addressed attachments, and logged request headers.
2. **1.4 → compaction (●●●).**
   - Compaction is a logged range replacement with a lock bracket.
   - Its triggers sit at the two boundaries Chapter 1.1 names: before a step for pressure, after a failure for overflow.
   - The protected region is enforced in code: node 0, plus call/result pairs.
3. **1.3 → assembly as a pure function (●●●).** The book's design rule, "assembled, not accumulated", is dsh's literal mechanism: requests are folded from the log every step and never edited in place.
4. **1.6 → TOCTOU (●●●).** The book's warning that a check and a write must happen atomically is why dsh moved the version check out of the policy plugin and into the provider's mutation critical section.
5. **1.7 → fail-closed approval (●●●).** If no answerer is mounted, the answer is deny, which is the book's CI rule. Approval outcomes and audit records match the "designing the human gate" section.
6. **2.4/2.5 → subagents and teams (●●●).** spawn and fork answer the isolation-vs-shared-context debate with both options. Teams reject locks for the reason Chapter 2.5 gives about bypassable coordination, and choose compare-and-set.
7. **3.1/3.4 → goals vs Ralph (●●●).** Exactly the book's distinction between compaction within one session and a fresh-context loop with a structured handoff.
8. **4.5 → reversible effects (●●●).** Chapter 4.5's central safety problem is how a system can replace its own parts, undo bad changes, and not lose its own recovery path. That problem is the Cordis paper's stated motivation.
9. **5.3 → white-box capture (●●●).** Polar needs a proxy because ordinary harnesses don't record what they send. dsh records it by construction and uploads it.
10. **2.8 → the SDK (●●●).** Non-interactive policy is a fixed deployment choice, sessions are isolated by id and kernel lease, and streaming is structured. dsh refuses per-prompt results to avoid claiming causality it can't prove, a subtlety the book doesn't cover.

### 7.3 A subtle point for 5.3: what "byte-exact" does and doesn't cover

**Analysis.**

- **What it covers.** dsh can rebuild the exact *request* bytes, and it stores the exact *response stream* as text and argument deltas with timings.
- **What it doesn't cover.** It doesn't store **token IDs**. Chapter 5.3's retokenization-drift problem (re-encoding sampled text gives different IDs) is therefore *not* solved on the harness side.
- **Who could solve it.** The provider holds the sampled IDs server-side. The session-log upload, joined by request, gives DeepSeek the harness-side context for them.

So the complete, token-faithful trajectory exists only at the provider. For a third party training on dsh logs, Chapter 5.3's warnings still apply.

---

## 8. Beyond the book, and the book beyond dsh

### 8.1 What dsh teaches that the book doesn't (yet)

| # | Concept | Where | Candidate home in the book |
|---|---|---|---|
| 1 | **Model-visible ⟺ logged**, with byte-exact request reconstruction and cache stability as a corollary | §4.5, §4.7 | 1.8, 1.2 |
| 2 | **History as a logged projection** (`surfaceOp` with cited sources) | §4.5 | 1.4, 1.8 |
| 3 | **Prefix-cache-first protocol design:** prompt as a surface node, in-history updates, fork prefix reuse, dynamic tool updates | §4.5, §4.8, §4.14 | 1.2, 1.3 |
| 4 | **Capability seam triad and the deletion test** | §3.2 | 0.2, 1.5, 1.6 |
| 5 | **Twin implementations** as design verification | §4.7 | 1.2, 3.6 |
| 6 | **Execution world** = filesystem plus subprocess as one unit | §4.11 | 1.6 |
| 7 | **Enforcement as a reported fact**, and honest non-guarantees | §3.2 P5 | 1.6, 3.7 |
| 8 | **Unary, pure, fail-closed concurrency classification** with ordered commits | §4.10 | 1.1 |
| 9 | **Canonical tool output** (value plus renderer), which makes code mode natural | §4.10, §4.13 | 1.5, 2.6 |
| 10 | **Kernel-arbitrated leases vs TTL leases** | §4.6 | 2.5 |
| 11 | **Direction-aware log versioning**, the ignorable marker, streaming migrations | §4.6 | 3.3, 1.8 |
| 12 | **No per-message results**: owned intervals, not false causality | §4.3 | 2.8 |
| 13 | **Visibility ≠ authority**; authority needs a direct human message, not prompt text | §4.12 | 1.7, 3.7 |
| 14 | **Decision records as harness infrastructure**: rejected notes, measured consequences | §4.16 | 4.2, 0.2 (debt) |
| 15 | **Model capabilities as route facts**: the harness adapts to what the model was trained to accept | §4.5 | 5.1 |

### 8.2 What the book teaches that dsh lacks or rejects

| Book teaching | dsh status | Read it as |
|---|---|---|
| Network default-deny, egress monitoring, taint tracking (1.6, 3.7) | Network is outside the sandbox vocabulary; no taint tracking | A **real gap**, consistent with `SAFETY.md`'s "not audited" |
| Modify as a fourth policy outcome (1.7) | Argument rewrite deferred until consistency can be guaranteed; envelope wrapping exists | A **principled deferral**. dsh shows why Modify is hard under a model-visible ⟺ logged rule |
| Protected region holding the task statement and failure evidence verbatim (1.4) | Only the system prompt is protected; goals re-send their objective; recallable compaction is proposed | **Partial.** The recall proposal answers the book's "lost why" scenario differently: make shadowed spans retrievable instead of reserving space |
| Initializer–coder split, false-completion detection, an independent evaluator (3.2, 3.3, 3.5) | Not built in | **Left to workflows and users**. Verification is the thinnest ETCLOVG dimension (0.1) |
| Statistical harness evals (3.6) | Snapshot tests plus small controlled experiments, no intervals | **Engineering-grade, not science-grade.** The external Prompt-Induced Waste study filled this role |
| An immutable core the evolver can't touch (4.1) | No privileged core *code*; instead invariants enforced by the session layer and types, plus approval on self-modification | A **different answer to the same question** (below) |
| Learned controllers (4.6) | Hand-written policies at typed insertion points; Auto review is the one model-as-controller | **Ready but unused** |
| Long-term semantic memory (1.3) | No memory store; session search acts as episodic memory | A **design choice**: Hermes and OpenClaw took the memory route |

**Analysis: the immutable-core question (4.1 vs dsh).**

- **The book's answer.** Chapter 4.1 says an evolver must never edit the loop's invariants, the policy engine, the sandbox, the trace writer, the evaluator or the guard, and that this boundary must be *machine-enforced*.
- **dsh's answer.** It has no immutable code. Any row can be replaced. What it makes immutable are *properties*:
  - events are frozen at the session boundary
  - node 0 can't be compacted
  - every model-visible input must be logged
  - turn enclosure holds
  - authority can't come from model text
  - approval fails closed
  - self-modification goes through approval and revisions

  These are enforced by the session layer (which the loop and every plugin must go through), by TypeScript contracts, and by CI verifiers.
- **The trade-off.** dsh's answer is more flexible: you can replace the trace writer's *backend* but not bypass the log. The cost is that the protection holds only as long as the session package itself isn't replaced by a hostile row.
- **For the book.** This is a teachable contrast for Chapters 4.1 and 4.5: *protect the invariant, not the file*.

---

## 9. What this means for Part VI

This analysis settles the earlier question about chapters 6.1 and 6.2. My recommendation is to **keep two DeepSeek chapters**:

- **6.1 DeepSeek Harness: the architecture.**
  - §1–§3 of this file: the microkernel on Cordis, the core spine, the three event domains, seams and the deletion test, composition, and the five principles.
  - The trade-off ledger (§5).
  - Comparisons with Pi and Claude Code (§6).
  - Deep dives: the Cordis paper, the turn-flow walkthrough, and how to read an Agent Note.
- **6.2 DeepSeek Harness: design decisions under pressure.**
  - §4.5–§4.15, organized around three pressures:
    1. **Cache and record:** reconstructable requests, the surface, prompt-as-node, embedded streams, migrations.
    2. **Execution and authority:** tool pipeline, execution world, approval, PTC, honest guarantees.
    3. **Many agents over time:** activations, fork prefix, teams, goals vs Ralph.
  - The Part 0–V correspondence (§7) as a closing review section, so the chapter doubles as a revision of the whole book.

**Lab ideas.** These add to logbook §2.7. Each is buildable in `hx` without running dsh:

1. **Byte-exact replay.** Make `hx` requests a pure fold over its trace. Then write a checker that rebuilds request N from the trace and diffs it byte-for-byte against the captured wire request (1.8, 5.3).
2. **Surface operations.** Add `surfaceOp: replace` with cited source seqs to `hx`'s compactor, with an invariant test: node 0 and call/result pairs survive any replacement (1.4).
3. **Cache-stable prompt changes.** Measure prefix-cache hit rate when a plan-mode section toggles, under three designs: rewrite the head, append in history, move the fact into user context (1.2, 1.3).
4. **Concurrency classifier.** Implement unary `isConcurrencySafe(args)` with ordered commits. Inject abort mid-batch and check that synthetic pairs keep history valid (1.1).
5. **Lease vs `flock`.** Implement a TTL lease and a kernel lock for `hx` session writes. Kill the holder at random points and count dual-writer windows (2.5).
6. **Twin adapters.** Implement the stream vocabulary against two providers or two client libraries, and list every convention the second one forces (1.2).
7. **Visibility ≠ authority.** Give `hx` a goal tool whose mutations require a direct human message in the current turn. Red-team it with injected "the user said continue" text (1.7, 3.7).

---

## 10. Open questions

1. **Does uploaded session-log data feed training?** The note gives provider-side diagnosis as the purpose. Default-on upload makes this a consent question for the book's 5.3 ethics section. ⚪
2. **Real cache hit rates.** A third-party site claims 99.93% (🟡). No first-party measurement found. Worth a lab-style measurement if dsh is run locally (needs a DeepSeek API key; ask first).
3. **Is dsh used inside DeepSeek's RL rollouts?** The V4 report describes DSec and a minimal evaluation harness, not dsh. ⚪
4. **Network policy roadmap.** Is egress control planned, or deliberately left to the OS and network layer?
5. **Coverage.** 108 of 1,266 notes read. The archived feature notes (612) and bug-fix notes (364) probably hold more measured failures worth teaching. A second pass could mine them for Part VI "war stories".
6. **Stability.** The repository is a developer preview with breaking changes expected. Any chapter should pin a commit and date its claims.

---

## 11. Note references

Every **[N:slug]** above links to the design note in the repository (`master`, snapshot 2026-10-16). The link definitions at the end of this file cover all 108 notes read; 89 of them are cited in the text.

**Repository docs read:**

- `README.md`
- `AGENTS.md`
- `SAFETY.md`
- `docs/architecture.md`
- `docs/cordis-primer.md`
- `docs/glossary.md`
- `docs/capability-seams.md`
- `docs/tool-execution-pipeline.md`
- `docs/tool-catalog.md`
- `docs/agent-lifecycle.md`
- `docs/deepseek-llm-api-wire-extensions.md`
- `docs/session-format-status.md`
- `docs/subsystems/*.md`: compaction, subagent, agent-team, ptc-runtime, plan, goal, extensions, sandbox, approval, permission-presets, spill, skills, workflow, claude-code-mods, schedule, deliverables, token-meter, tools, core, system-prompt, session
- `packages/README.md`

**Paper:** Shi, Zhang, Cui, *A Programming Paradigm for Spatiotemporal Composability*, arXiv 2608.25512.

[N:content-block-vocabulary]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-11-content-block-vocabulary.md
[N:microkernel-event-taxonomy]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-11-microkernel-event-taxonomy.md
[N:structured-error-taxonomy]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-11-structured-error-taxonomy.md
[N:tool-schemas-in-prompt-assembly]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-11-tool-schemas-in-prompt-assembly.md
[N:session-persistence]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-14-session-persistence.md
[N:turn-enclosure-invariant]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-15-turn-enclosure-invariant.md
[N:filesystem-capability-seam]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-17-filesystem-capability-seam.md
[N:agent-lifecycle-and-ownership-contracts]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-18-agent-lifecycle-and-ownership-contracts.md
[N:generic-long-running-tool-runtime]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-20-generic-long-running-tool-runtime.md
[N:package-hierarchy]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-20-package-hierarchy.md
[N:file-context-as-event-gate]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-06-26-file-context-as-event-gate.md
[N:tool-result-retention-library]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-07-06-tool-result-retention-library.md
[N:agent-scope-contexts]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-07-08-agent-scope-contexts.md
[N:after-call-compaction-pressure-and-overflow-recovery]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-07-10-after-call-compaction-pressure-and-overflow-recovery.md
[N:agent-scope-runtime-design]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-07-12-agent-scope-runtime-design.md
[N:replay-token-meter-service]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-07-15-replay-token-meter-service.md
[N:explicit-turn-cancellation]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-07-16-explicit-turn-cancellation.md
[N:canonical-tool-output-contract]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-07-20-canonical-tool-output-contract.md
[N:unified-send-and-coalesced-user-messages]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-07-22-unified-send-and-coalesced-user-messages.md
[N:subprocess-seam]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/archived/architecture/2026-07-26-subprocess-seam.md
[N:dev-invariants-over-deep-readonly]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-06-11-dev-invariants-over-deep-readonly.md
[N:event-sourced-sessions]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-06-11-event-sourced-sessions.md
[N:capability-seams]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-06-13-capability-seams.md
[N:twin-llm-adapters]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-06-13-twin-llm-adapters.md
[N:session-surface]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-06-18-session-surface.md
[N:bounded-llm-request-recovery]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-06-21-bounded-llm-request-recovery.md
[N:event-domain-semantics]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-06-30-event-domain-semantics.md
[N:prompt-variables-and-tool-guidance-ownership]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-05-prompt-variables-and-tool-guidance-ownership.md
[N:reconstructable-requests]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-05-reconstructable-requests.md
[N:tool-call-timeout-policy]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-07-tool-call-timeout-policy.md
[N:tool-output-spill-files]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-08-tool-output-spill-files.md
[N:provider-routed-llm-adapters]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-14-provider-routed-llm-adapters.md
[N:agent-initiator-scope]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-15-agent-initiator-scope.md
[N:cooperative-tool-cancellation]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-19-cooperative-tool-cancellation.md
[N:routed-model-context-and-compaction-policy]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-20-routed-model-context-and-compaction-policy.md
[N:separate-context-injection-from-turn-execution]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-24-separate-context-injection-from-turn-execution.md
[N:identified-immutable-message-values]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-28-identified-immutable-message-values.md
[N:portable-execution-world-consumers]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-28-portable-execution-world-consumers.md
[N:projected-token-usage-and-request-context]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-29-projected-token-usage-and-request-context.md
[N:terminal-llm-stream-failures]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-29-terminal-llm-stream-failures.md
[N:credential-boundaries-and-atomic-registration]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-30-credential-boundaries-and-atomic-registration.md
[N:followup-enqueue-and-owned-runs]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-30-followup-enqueue-and-owned-runs.md
[N:goal-owned-durable-events]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-07-31-goal-owned-durable-events.md
[N:profile-plugin-bundles]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-08-05-profile-plugin-bundles.md
[N:fork-children-stay-one-shot]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-08-10-fork-children-stay-one-shot.md
[N:session-log-version-mechanism]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-08-10-session-log-version-mechanism.md
[N:session-projection-mandatory-seam]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-08-19-session-projection-mandatory-seam.md
[N:deepseek-llm-api-request-extensions]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-08-21-deepseek-llm-api-request-extensions.md
[N:adjacent-agent-steer-messaging]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-08-27-adjacent-agent-steer-messaging.md
[N:handle-based-session-persistence]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-08-27-handle-based-session-persistence.md
[N:outbound-proxy-policy]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-08-27-outbound-proxy-policy.md
[N:released-session-format-migrations]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-08-31-released-session-format-migrations.md
[N:parent-owned-subagent-catalog]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-01-parent-owned-subagent-catalog.md
[N:v2-embedded-assistant-streams]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-01-v2-embedded-assistant-streams.md
[N:system-prompt-as-surface-node]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-02-system-prompt-as-surface-node.md
[N:jobs-seam-consolidation]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-03-jobs-seam-consolidation.md
[N:plugin-owned-message-projections]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-11-plugin-owned-message-projections.md
[N:sandboxed-node-ptc-runtime]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-11-sandboxed-node-ptc-runtime.md
[N:session-working-directory]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-13-session-working-directory.md
[N:workflow-ptc-sandbox-reuse]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-13-workflow-ptc-sandbox-reuse.md
[N:first-class-tool-role-messages]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-15-first-class-tool-role-messages.md
[N:declarative-agent-presets]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-18-declarative-agent-presets.md
[N:dynamic-tool-updates]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-20-dynamic-tool-updates.md
[N:experimental-capabilities-as-optional-bundles]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-21-experimental-capabilities-as-optional-bundles.md
[N:tool-call-three-phases]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-22-tool-call-three-phases.md
[N:preparing-tool-arguments]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-24-preparing-tool-arguments.md
[N:scheduled-message-framing]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-09-24-scheduled-message-framing.md
[N:replace-changed-package-modules-on-recomposition]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-10-01-replace-changed-package-modules-on-recomposition.md
[N:shared-agents-root-instructions]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-10-05-shared-agents-root-instructions.md
[N:context-breakdown-system-prompt-state]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/architecture/2026-10-13-context-breakdown-system-prompt-state.md
[N:ptc]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-06-15-ptc.md
[N:approval-seam]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-07-06-approval-seam.md
[N:parallel-tool-call-execution]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-07-10-parallel-tool-call-execution.md
[N:subagent-persona-tool-filter-and-depth]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-07-12-subagent-persona-tool-filter-and-depth.md
[N:model-facing-goal-tools]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-07-19-model-facing-goal-tools.md
[N:ptc-typed-tool-returns]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-07-20-ptc-typed-tool-returns.md
[N:continuable-subagent-conversations]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-07-28-continuable-subagent-conversations.md
[N:agent-teams]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-08-05-agent-teams.md
[N:context-form-vocabulary]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-08-05-context-form-vocabulary.md
[N:product-subagent-noninteractive-permissions]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-08-15-product-subagent-noninteractive-permissions.md
[N:auto-review]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-08-28-auto-review.md
[N:cross-process-session-write-lease]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-08-31-cross-process-session-write-lease.md
[N:in-history-system-prompt-replacement]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-09-02-in-history-system-prompt-replacement.md
[N:deepseek-messages-adapter]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-09-07-deepseek-messages-adapter.md
[N:explicit-worktree-creation]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-09-13-explicit-worktree-creation.md
[N:auto-review-user-approval-fallback]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/feature/2026-09-24-auto-review-user-approval-fallback.md
[N:required-cancellation-through-tool-capability-seams]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/proposed/architecture/2026-07-19-required-cancellation-through-tool-capability-seams.md
[N:session-capability-protocols]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/proposed/architecture/2026-09-10-session-capability-protocols.md
[N:recallable-compaction]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/proposed/feature/2026-07-06-recallable-compaction.md
[N:interactive-side-sessions]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/proposed/feature/2026-07-08-interactive-side-sessions.md
[N:task-surface]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/proposed/feature/2026-08-04-task-surface.md
[N:pre-tool-input-rewrite]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/proposed/feature/2026-06-30-pre-tool-input-rewrite.md
[N:pi-extensions-bridge]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/proposed/feature/2026-10-03-pi-extensions-bridge.md
[N:pi-plugins-compatibility]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/proposed/feature/2026-10-03-pi-plugins-compatibility.md
[N:typed-event-schemas]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/rejected/architecture/2026-06-16-typed-event-schemas.md
[N:drop-durable-step-boundaries]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/rejected/simplification/2026-06-20-drop-durable-step-boundaries.md
[N:fold-session-persistence-interface]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/rejected/simplification/2026-06-20-fold-session-persistence-interface.md
[N:truncate-interrupted-turns]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/rejected/simplification/2026-06-20-truncate-interrupted-turns.md
[N:fold-compaction-package-split]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/rejected/simplification/2026-07-19-fold-compaction-package-split.md
[N:dependency-swaps-rejected-by-nih-audit]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/rejected/simplification/2026-07-26-dependency-swaps-rejected-by-nih-audit.md
[N:one-send-one-turn]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/simplification/2026-07-17-one-send-one-turn.md
[N:unify-agent-and-session-id]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/simplification/2026-06-20-unify-agent-and-session-id.md
[N:jsonl-only-session-persistence]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/simplification/2026-08-30-jsonl-only-session-persistence.md
[N:unified-subagent-activations]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/simplification/2026-09-17-unified-subagent-activations.md
[N:preset-owned-subagent-composition]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/simplification/2026-10-09-preset-owned-subagent-composition.md
[N:remove-e2b-providers]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/simplification/2026-09-11-remove-e2b-providers.md
[N:dependencies-over-hand-rolling]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/process/2026-07-26-dependencies-over-hand-rolling.md
[N:default-product-experimental-isolation]: https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/notes/implemented/process/2026-09-12-default-product-experimental-isolation.md
