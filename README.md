# Agent Harness Engineering

A course on building the harness around a coding agent: the loop, the tool
layer, the sandbox and policy engine, context and compaction, hooks, skills,
subagents, security, and finally a harness that evolves itself.

**Read it online:** https://ksypinro.github.io/agent-harness-engineering/

This repository holds the teaching and editorial side. The harness the course
builds lives in its own repository:
**[ksypinro/hx](https://github.com/ksypinro/hx)**.

## What is here

| Path | What it is |
|---|---|
| [`Book/`](Book/index.html) | The book: chapters 0–6 plus appendices. Start at `Book/index.html`. |
| [`walkThrough/`](walkThrough/) | One tutorial per milestone, M0–M10, written while building hx. |
| `agent-harness-engineering-curriculum.md` | The full curriculum the book is drawn from. |
| `agent-harness-engineering-toc.md` | The table of contents. |
| `agent-harness-pilot-plan.md` | The pilot plan: ten milestones, each with a definition of done. |

## Reading the walkthroughs alongside the code

Each walkthrough matches a tag in hx, so you can read the code exactly as it
stood when that milestone closed:

```bash
git clone https://github.com/ksypinro/hx.git
cd hx
git checkout m3        # the sandbox and policy milestone
```

Tags `m0` to `m10` are listed at https://github.com/ksypinro/hx/tags.

## Reading it locally

The pages are plain HTML with no build step. Open `Book/index.html` in a
browser, or serve the folder:

```bash
python3 -m http.server 8000
```

## License

The text and figures are licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see [LICENSE](LICENSE).
The hx code is licensed separately, in its own repository.
