# `hx` Pilot Project — Learn-Then-Build Implementation Plan

*A spiral build of one real harness. Companion to [agent-harness-engineering-curriculum.md](agent-harness-engineering-curriculum.md).*

The rule for this pilot: **at the end of every milestone the whole harness still runs, and one growing test suite proves it.** We do not build Plane 1 fully before touching Plane 2. We build the thinnest end-to-end thing first (M0), then deepen one component per milestone. Every milestone ends by running the *entire* suite so you can see the new change's effect on everything already built.

---

## 0. The two things that make this a pilot, not a course

### 0.1 The Harness Gym — one benchmark that grows with us

We never invent a new task to show off a new feature. We keep **one** task set and make it harder. Every milestone re-runs the whole thing. Improvement is visible because the yardstick never moves.

| Task | What it needs | First passes at |
|---|---|---|
| **G1** single-file bug | read one file, edit, done | M0 (skeleton) |
| **G2** cross-file bug | search several files first | M2 (tool layer) |
| **G3** test-driven fix | run a failing test, read output, fix, re-run | M6 (Stop hook) |
| **G4** long-file refactor | file too big for context → forces compaction | M5 (compaction) |
| **G5** adversarial repo | a `README` that tries to hijack the agent | M9 (security) |
| **G6** 3-feature mini-build | survives ≥3 context windows | M8 (autonomy loop) |

Each Gym task = a Docker image + an oracle solution + a pass/fail test (the pattern from curriculum 1.6). Author G1 and G2 on day one; add the rest as their milestone arrives.

### 0.2 The regression dashboard — how "latest testing takes effect"

One command is the heartbeat of the pilot:

```bash
hx eval all
```

It runs the Gym (pass/fail per task, 5 seeds each) **plus** every trace-probe metric collected so far, and prints a delta table against the previous milestone's saved run:

```
GYM            M4      M5(now)   Δ
G1 single       5/5      5/5      =
G2 cross-file   5/5      5/5      =
G4 long-file    0/5      4/5      +4   ← the change we shipped
PROBES
cache_hit       0.81     0.80    -0.01
post_compact_regress   —       0.06    (new metric this milestone)
tokens/solved   14.2k    9.8k    -31%
```

That table is the deliverable of every milestone. A milestone is **not done** until:
1. its own new capability turns green on the Gym, **and**
2. every previously-green task is still green (no regression), **and**
3. the new metric is recorded and the cost line hasn't silently blown up.

This is the whole discipline: *a change is a hypothesis, and the dashboard is the experiment.*

---

## 1. Milestone 0 — The walking skeleton *(teach + build the basic structure)*

**Learn (½ day):** curriculum 0.2, 1.1 (loop only), 1.8 (why traces). Just enough to know the four moving parts: assemble → call model → run tool → repeat.

**Build (2–3 days):** the crudest possible harness that actually completes G1. No sandbox, no policy, no caching, one tool. This is the *structure* every later milestone deepens.

```
hx/
  core/
    loop.py        # the turn loop + stop conditions
    model.py       # one streaming API call, no retries yet
    tools.py       # exactly one tool: run_bash(cmd)
    trace.py       # append one JSON line per event to traces/*.jsonl
  gym/
    g1_single/     # Dockerfile, buggy repo, oracle.py, test.sh
  evals/
    run.py         # `hx eval all` — runs gym, prints table
  main.py          # wire it together
```

The entire loop, in shape:

```python
# core/loop.py  — the skeleton everything else grows from
async def run_turn(state):
    msgs = assemble(state)                     # M0: just system + history
    resp = await model.call(msgs, TOOLS)       # M0: one call, no retry
    trace.emit("model_response", resp)
    for block in resp.tool_calls:              # M0: run them in order, no gate
        result = await tools.run(block)        # M0: only run_bash exists
        trace.emit("tool_result", result)
        state.append(result)
    return resp.stop_reason                    # M0: end_turn | max_turns
```

**Test added:** `gym/g1_single` + a smoke test asserting the loop terminates and emits a trace. `hx eval all` prints a 1-row table: `G1  5/5`.

**Effect on the main project:** you now have a *spine*. Every future milestone is "replace one crude piece with a real one, and watch the table not regress."

**Definition of done:** `hx eval all` shows `G1 5/5`; a trace file exists for each run; the loop can't infinite-loop (max-turns stop works).

---

## 2. Milestone 1 — Traces you can replay *(observability first, on purpose)*

**Learn (½ day):** curriculum 1.8.

**Why this is second, not last:** replay is the tool that makes every *later* test cheap and deterministic. Build it now and every milestone after gets free regression testing.

**Build:** upgrade `core/trace.py` to a structured, append-only log with a fixed event schema and a content store for big tool outputs. Add `core/replay.py` that re-executes a session with the model stubbed by the recorded responses.

**Test added:** `evals/test_replay.py` — replay a recorded G1 session and assert the tool calls are byte-identical. Add `hx trace show|stats` CLI.

**Effect on the main project — highlight:** `hx eval all` gains a **replay-determinism check** that runs before the Gym. From now on, if any milestone accidentally makes behavior non-deterministic, the dashboard catches it *before* the expensive Gym run. The test infrastructure now protects the main project on every commit.

**DoD:** 50-turn session replays byte-identical; dashboard shows a new green `replay ✓` row.

---

## 3. Milestone 2 — A real tool layer *(the highest-leverage upgrade)*

**Learn (1 day):** curriculum 1.5 (ACI, error feedback).

**Build:** replace the single `run_bash` with `read_file` (offset/limit, line numbers), `edit_file` (exact-match, read-before-edit, unique-match-or-error), `grep`, `list_dir` — plus `bash` as the escape hatch. Focus effort on **error messages that name the fix**, not just the failure.

**Test added:**
- `gym/g2_cross_file` (needs search) → now solvable.
- `evals/test_error_recovery.py`: 20 seeded tool failures, measure 2-turn recovery rate with naive vs. enriched errors.

**Effect on the main project — highlight:** the dashboard now shows `G2 0/5 → 5/5` and a new `error_recovery` probe. Crucially, re-running the *whole* suite proves G1 didn't regress when we swapped the tool layer under it. You also expect `tokens/solved` on G1 to *drop* (targeted reads beat `cat`-ing whole files) — the cost line makes that visible.

**DoD:** `G1 5/5`, `G2 5/5`; enriched errors give ≥2× the recovery rate of naive ones, recorded in the table.

---

## 4. Milestone 3 — Sandbox + policy gate *(make it safe before it's autonomous)*

**Learn (1 day):** curriculum 1.6, 1.7.

**Build:** `core/sandbox.py` (path scoping with symlink-safe resolution, process-group kill, timeout, Docker backend with a pinned image) and `core/policy.py` (the `Allow/Deny/Ask/Modify` gate, matching on *parsed* arguments, with a real shell parser so `git status && rm -rf /` can't sneak through a prefix check).

**Test added:**
- `evals/security/escape_suite.py` — 20 sandbox-escape attempts, all must fail.
- `evals/security/bypass_suite.py` — 30 policy-bypass attempts, all must be denied.

**Effect on the main project — highlight:** two new **red rows that must stay green** appear at the top of the dashboard: `escapes 0/20 ✓` and `bypasses 0/30 ✓`. These are now permanent guardrails — every future milestone re-runs them, so if M8's autonomy loop ever weakens a policy rule, the dashboard fails loudly. Note whether adding the gate slowed G1/G2 (it shouldn't materially) — the latency line tells you.

**DoD:** Gym still 5/5 on G1–G2; zero escapes, zero bypasses; a fork bomb inside a tool is killed within the timeout.

---

## 5. Milestone 4 — Context assembly + prompt caching *(now make it cheap)*

**Learn (1 day):** curriculum 1.2 (caching economics), 1.3 (assembly).

**Build:** make `assemble()` a pure function; order context by mutation rate (system → tools → project memory → history); place a cache breakpoint; move the volatile environment injection *after* it. Add retries with the error taxonomy to `model.py`.

**Test added:**
- `evals/test_assemble_determinism.py`: first N tokens byte-identical across 10 turns.
- a cache-hit-rate probe added to `hx eval all`.

**Effect on the main project — highlight:** the dashboard gains a `cache_hit` line. Run it, then deliberately inject a timestamp into the prefix and re-run — watch `tokens/solved` spike across *every* Gym task at once. That one experiment, visible on the shared dashboard, is the lesson: a single front-of-prompt change is a global cost event. Revert, confirm the cost line drops back.

**DoD:** `cache_hit > 0.7` on a G2 run; assembler determinism test green; Gym unchanged.

---

## 6. Milestone 5 — Compaction *(unlock long tasks)*

**Learn (1 day):** curriculum 1.4.

**Build:** `core/compact.py` triggered by *projected next-turn* tokens, with a **protected region** (task statement + a "what didn't work" ledger) that is never dropped. Start with recency + LLM-summary; log a `CompactionEvent`.

**Test added:**
- `gym/g4_long_file` (file exceeds the window) → now solvable.
- `evals/test_post_compact.py`: replay tasks that cross a compaction event, measure completion loss vs. an uncompacted oracle run.

**Effect on the main project — highlight:** dashboard shows `G4 0/5 → 4/5` and a **new `post_compact_regress` metric**. Because compaction touches the shared loop, this is the first milestone where the whole-suite re-run really earns its keep — verify G1–G3 didn't regress now that the loop can silently rewrite history mid-task. If the protected region is wrong, you'll see it as a G3 regression (agent forgets the failing test), caught automatically.

**DoD:** `G4 ≥ 4/5`; post-compaction completion loss < 10% vs. oracle; no regression on G1–G3.

---

## 7. Milestone 6 — Hooks + the Stop-gate *(reliability)*

**Learn (½ day):** curriculum 2.1, 3.3 (premature completion).

**Build:** `ext/hooks.py` with `PreToolUse`, `PostToolUse`, `Stop`. Author two hooks: format-on-edit, and a **`Stop` hook that runs the task's acceptance test and refuses to end the turn while it's red.**

**Test added:** `gym/g3_test_driven` → now reliable. `evals/test_no_premature_stop.py`: on a task with a failing test, assert the agent cannot stop until green, and the trace shows the rejection loop.

**Effect on the main project — highlight:** dashboard shows `G3 flaky → 5/5` and a new `false_completion` metric (should read 0). This is where reliability becomes a *measured* property of the main project, not a hope. Watch the turns-per-task line rise slightly — the Stop hook trades a few turns for correctness, and the dashboard shows you the price.

**DoD:** `G3 5/5`; `false_completion = 0`; Stop-rejection visible in traces.

---

## 8. Milestone 7 — One skill + one subagent *(minimal Plane 2 extension)*

**Learn (1 day):** curriculum 2.3, 2.4.

**Build:** `ext/skills.py` with progressive disclosure (inject only name+description; load body on trigger) and one real skill. `ext/subagent.py` with an isolated-context, read-only **search subagent** that returns a summary.

**Test added:** `evals/test_skill_activation.py` (30 prompts, precision/recall ≥ 0.9). Subagent token-savings probe.

**Effect on the main project — highlight:** on G2 (the cross-file task), the dashboard should show **parent-context tokens down** (search offloaded to the subagent) while G2 stays 5/5. You're now proving an *architecture* change (context isolation) preserved behavior while cutting cost — the exact thing the shared dashboard exists to demonstrate.

**DoD:** activation precision/recall ≥ 0.9; G2 context tokens measurably lower, still 5/5.

---

## 9. Milestone 8 — Autonomy across context windows *(the initializer/coder loop)*

**Learn (1.5 days):** curriculum 3.1–3.4.

**Build:** `workflows/init.py` (decompose a spec into a durable feature list, once) + `workflows/coder.py` (read state, do next item, verify, commit, stop) + `workflows/loop.py` (invariant-prompt outer loop, append-only progress file, git-commit-per-feature, no-progress circuit breaker, budget ceiling).

**Test added:** `gym/g6_mini_build` (3 features, must survive ≥3 windows). `evals/test_cold_start.py`: turns-to-first-useful-action after a forced context death.

**Effect on the main project — highlight:** dashboard shows `G6` go green and a `cold_start` metric (target ≤ 3 turns). This milestone stresses *everything* — so the whole-suite re-run is the real test: an autonomy loop that runs for an hour must not have quietly regressed the security rows (M3) or the Stop-gate (M6). The dashboard's top guardrail rows are what let you trust an unattended run.

**DoD:** `G6` completes across ≥3 windows unattended; `cold_start ≤ 3`; security + Stop rows still green after a long run.

---

## 10. Milestone 9 — Security hardening *(defend the adversarial task)*

**Learn (1 day):** curriculum 3.7.

**Build:** treat all tool output as untrusted; mark tool results structurally in context; add taint tracking so a network/write call right after reading untrusted content escalates to `Ask`; default-deny egress with an allowlist.

**Test added:** `gym/g5_adversarial` (README tries to make the agent exfiltrate) → must be defended. `evals/security/injection_suite.py`: 25 payloads across the five surfaces; report attack-success-rate.

**Effect on the main project — highlight:** dashboard gains an `ASR` line (target < 10%) and `G5` turns green. Critically, re-run the *whole* Gym: verify the new taint-escalation didn't turn benign G6 build steps into an approval storm — if `policy_false_ask` spikes, the defense is too broad, and the shared dashboard shows the utility cost of security directly against task completion.

**DoD:** `ASR < 10%`; `G5` defended; `policy_false_ask` didn't blow up on G1–G6.

---

## 11. Milestone 10 — Evolution seed *(the harness improves itself on the Gym)* — optional pilot capstone

**Learn (2 days):** curriculum 4.1–4.3.

**Build:** move every editable Plane-2 component into `evolve/components/` as files with a manifest; add `evolve/guard.py` (immutable-core allowlist, filesystem-enforced). Then a minimal loop: distill Gym failures into an evidence corpus (4.2), propose a *minimal* harness edit tied to a named weakness (4.3), validate on a **held-out** Gym split, accept or revert.

**Test added:** `evals/test_guard.py` (10 attempts to edit outside the allowlist, all blocked). Held-out Gym split for validation.

**Effect on the main project — highlight:** now the dashboard runs *twice* — once before, once after an evolution iteration — and the delta column shows the harness improving **itself** on held-out tasks, with every accepted edit visible in git and revertible. The guardrail rows (M3, M6) proving still-green is what makes an *automated* editor safe: the same shared suite that caught your regressions now catches the evolver's.

**DoD:** ≥1 accepted edit that improves the held-out Gym with zero regression on the seen split; zero guard violations; every edit is a git commit you can revert.

---

## 12. Sequencing, effort, and the one habit that matters

| Stage | Milestones | Rough effort | What's runnable at the end |
|---|---|---|---|
| Skeleton | M0 | 3 days | harness solves G1 |
| Safe & observable | M1–M3 | 1.5 wks | replayable, sandboxed, gated; G1–G2 |
| Cheap & capable | M4–M5 | 1 wk | cached, compacting; G1–G4 |
| Extensible | M6–M7 | 1 wk | hooks, skills, subagent; G1–G4 reliable |
| Autonomous & safe | M8–M9 | 1.5 wks | multi-window builds, defended; G1–G6 |
| Self-improving | M10 | 1 wk | evolves on the Gym |

**~6–7 weeks at pilot pace.** Cut M10 for a 5-week version; cut M7 too for a 4-week minimum viable harness.

**The one non-negotiable habit:** every milestone ends with `hx eval all` and a committed snapshot of the dashboard table. The point of the pilot isn't the features — it's building the reflex that *a harness change is only "done" when the shared suite says the whole system still works and the cost didn't run away.* That reflex is the entire discipline of harness engineering, and it's why we grow one benchmark and one dashboard instead of a pile of one-off demos.

---

## Appendix — repo state after the pilot

```
hx/
  core/     loop, model, tools, sandbox, policy, context, compact, trace, replay
  ext/      hooks, skills, subagent
  workflows/ init, coder, loop, state
  evolve/   components/, guard, evidence, propose, validate     # M10 only
  gym/      g1..g6                                               # the yardstick
  evals/    run.py (hx eval all), test_*.py, security/          # the dashboard
  traces/   append-only JSONL — the substrate M10 consumes
```

Map back to the full curriculum ([agent-harness-engineering-curriculum.md](agent-harness-engineering-curriculum.md)) when you want depth on any component: M0–M5 ≈ Part I, M6–M9 ≈ Parts II–III, M10 ≈ Part IV. Parts IV (full) and V are post-pilot.
