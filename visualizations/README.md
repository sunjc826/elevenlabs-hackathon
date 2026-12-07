# Visualizations

Everything made with the [visual-explanations skill](../.agents/skills/visual-explanations/SKILL.md). Each folder holds `page.src.html` (what was written) and `index.html` (assembled, self-contained). Rebuild all after a kit change with `node .agents/skills/visual-explanations/scripts/assemble.mjs --all`.

- **Async FIFO step by step** — [`async-fifo/`](async-fifo/index.html) · [artifact](https://claude.ai/artifact/GMAzUiN5GoK4D2kZU5bGFE) · Line-by-line reading of a Verilog async FIFO, with a walkthrough of four pushes until `wfull` rises.
- **Blocking vs non-blocking** — [`blocking-vs-nonblocking/`](blocking-vs-nonblocking/index.html) · [artifact](https://claude.ai/artifact/U2qvV71RAugyvnQ5a6E9Xa) · Why `=` and `<=` in a clocked block give one flop or three: three near-identical modules fed the same input, traced edge by edge.
- **Skid buffer** — [`skid-buffer/`](skid-buffer/index.html) · [artifact](https://claude.ai/artifact/H4K9G8C9DX93EJNpy6GmkJ) · Why a valid/ready pipeline needs a skid register to cut the `ready` path: the plain stage, the skid buffer, and a two-cycle stall traced cycle by cycle.
