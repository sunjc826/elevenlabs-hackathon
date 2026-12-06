# Visualizations

Everything made with the [visual-explanations skill](../.agents/skills/visual-explanations/SKILL.md). Each folder holds `page.src.html` (what was written) and `index.html` (assembled, self-contained). Rebuild all after a kit change with `node .agents/skills/visual-explanations/scripts/assemble.mjs --all`.

- **Async FIFO step by step** — [`async-fifo/`](async-fifo/index.html) · [artifact](https://claude.ai/artifact/GMAzUiN5GoK4D2kZU5bGFE) · Line-by-line reading of a Verilog async FIFO, with a walkthrough of four pushes until `wfull` rises.
