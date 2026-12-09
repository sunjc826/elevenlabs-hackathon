# Visualizations

Everything made with the [visual-explanations skill](../.agents/skills/visual-explanations/SKILL.md). Each folder holds `page.src.html` (what was written) and `index.html` (assembled, self-contained). Rebuild all after a kit change with `node .agents/skills/visual-explanations/scripts/assemble.mjs --all`.

The pages are published at https://sunjc826.github.io/elevenlabs-hackathon/ . `pages/build.mjs` builds that site's index from the list below, so a new page appears there once it has a folder here and a line in this list in the same format. The date is the day the page was first made; the index's timeline and date sort use it.

- **Async FIFO step by step** — 2026-12-07 · [`async-fifo/`](async-fifo/index.html) · [artifact](https://claude.ai/artifact/GMAzUiN5GoK4D2kZU5bGFE) · Line-by-line reading of a Verilog async FIFO, with a walkthrough of four pushes until `wfull` rises.
- **Blocking vs non-blocking** — 2026-12-07 · [`blocking-vs-nonblocking/`](blocking-vs-nonblocking/index.html) · [artifact](https://claude.ai/artifact/U2qvV71RAugyvnQ5a6E9Xa) · Why `=` and `<=` in a clocked block give one flop or three: three near-identical modules fed the same input, traced edge by edge.
- **Skid buffer** — 2026-12-07 · [`skid-buffer/`](skid-buffer/index.html) · [artifact](https://claude.ai/artifact/H4K9G8C9DX93EJNpy6GmkJ) · Why a valid/ready pipeline needs a skid register to cut the `ready` path: the plain stage, the skid buffer, and a two-cycle stall traced cycle by cycle.
- **Timing closure basics** — 2026-12-09 · [`timing-closure/`](timing-closure/index.html) · [artifact](https://claude.ai/artifact/Q5VPx89Xy1tGzBhV4HzbyV) · Setup, hold, slack, critical path and Fmax for one register-to-register path, with sliders; the `ready` chain as a critical path; an annotated timing report.
- **Retiming and pipelining** — 2026-12-09 · [`retiming-pipelining/`](retiming-pipelining/index.html) · [artifact](https://claude.ai/artifact/VJqGf8vxqUeFE5aZcebLap) · The same datapath before and after a pipeline register, traced cycle by cycle; a register-placement explorer for balancing and retiming; alignment, valid/ready, what blocks retiming, DSP and block RAM registers.
