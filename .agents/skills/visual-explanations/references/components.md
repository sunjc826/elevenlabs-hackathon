# Kit components

All components are custom elements defined by `kit/kit.js`. Each reads its content from a child `<script type="text/plain">`, so code and notes need **no HTML escaping**. (The only sequence to avoid inside is a literal `</script>`.)

## Page skeleton

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Short subject name</title>
<!--kit:head-->
</head>
<body>
<main class="vx-page">
  <header class="vx-header"><h1>Short subject name</h1><p>One or two sentences on how to read the page.</p></header>
  <!-- components -->
</main>
<!--kit:script-->
</body>
</html>
```

The kit adds a theme menu to `.vx-header`: Auto, Light, Dark, then Dark+, Monokai, Dracula, One Dark, Nord, Solarized Dark and GitHub Dark. The published index page (`pages/build.mjs`) has the same menu and shares the stored choice.

A theme is one block of named colours in `kit/themes.css`: the page colours, the seven category colours and one `--tk-<kind>` per syntax kind. Nothing else knows a theme exists; the menu lists the blocks it finds in the page's CSS. To add one, run `node scripts/theme.mjs <shiki-theme-id> [name] [label]`, paste the block into `themes.css`, check the page colours by eye and fill in the `--vx-` category colours, then `assemble.mjs --all` to carry the new stylesheet into the saved pages. That step only swaps the inlined CSS: listings hold kinds, not colours, so their tokens are the same before and after.

Plain building blocks: `.vx-prose` (running text at reading width), `.vx-cards` (a grid; an optional `<h2>` then one `<div><h3>…</h3><p>…</p></div>` per card).

## `<vx-code>`: annotated listing

Code on the left, its explanation on the right, one grid row per chunk. Line numbers run continuously, except in a chunk with a backing file.

```html
<vx-code id="src" lang="verilog">
<script type="text/plain">
§legend write teal Runs in the write clock domain
§legend read magenta Runs in the read clock domain
§legend - - Shared or structural
§ write #ports | Write ports
    input  wire wclk, wrst_n, winc,
§§
`wclk` is the write clock.

A second paragraph. Supports `code`, **strong**, *em* and ^sup^.
§ read
    input  wire rclk,
§§
A chunk without a tag or id.
</script>
</vx-code>
```

- `§legend <key> <hue> <label>` declares a category. Hues: `teal magenta amber green blue red violet`; `- -` is the neutral entry.
- `§ <category> #<id> | <Tag>` starts a chunk. Every part is optional; a bare `§` starts a neutral chunk. The id is what a walkthrough step focuses.
- `§ … @<path>` backs the chunk with a file; see "Backing files" below.
- `§§` separates the cells of a chunk, in column order.
- Code cells are kept exactly, blank lines included. Note cells are paragraphs separated by blank lines.

Attributes:

| Attribute | Meaning |
|---|---|
| `lang` | Highlighting language, one value per code column, space-separated. See "Highlighting" below. |
| `keywords` | Extra space-separated words to colour as keywords in this listing. |
| `columns` | Default `code note`. Any sequence, e.g. `code code note` to compare two versions with a shared note, or `code code`. |
| `heads` | Column headings separated by `\|`, e.g. `heads="Verilog\|VHDL\|What changes"`. |
| `start` | First line number (default 1). |
| `active` | Chunk ids or 1-based chunk numbers to emphasize; the rest dim. `id:3-5` also marks lines 3 to 5 of that chunk. Usually set by `<vx-steps>`. |

### Backing files

A chunk can be an excerpt of a real file kept beside the page. Name the file in the chunk's header with `@path`, relative to the source page:

```
§ back @src/mac_stall.v | A bare enable: correct, and slow
§change The same two blocks, each now gated by `en`
    wire en = out_ready | ~out_valid;
```

- `assemble.mjs` checks the excerpt: every non-blank line of the chunk must occur in the file, in order, differing only in runs of spaces. The chunk may skip lines of the file. A line that is not there fails the build, so a snippet cannot drift from code that is at least a whole module.
- The chunk then shows the file's own line numbers, and gets a "Show in <file>" button. It opens the whole file in place of the snippet, the chunk's lines at full strength and the rest dimmed. Closed is the default: the snippet stays the thing the page teaches from.
- `§change <text>` is an optional caption above a chunk's code, for one sentence on how it relates to the chunk before it ("Replaces the two blocks above"). Use it when chunks are successive versions rather than consecutive parts. It works without a backing file.
- Only the first code column can be backed. `--save` copies the files a draft names into the page's folder. Keep a backing file small and complete: one module that would compile, without testbench or debug code. Nothing lints it yet.

### Highlighting

`assemble.mjs` tokenizes listings at build time with Shiki, using VS Code's own TextMate grammars. Each token is given a named kind (`keyword`, `control`, `string`, `function`, `option` and so on; `scripts/kinds.mjs` maps TextMate scopes to the kinds), and the page receives a JSON block of kinds per listing, so it stays dependency-free and holds no theme's colours. The mapping is exact for Light+, Dark+ and Monokai on the saved pages; a theme with rules finer than the kinds (One Dark's operators, say) can differ from VS Code on a few tokens. `lang` takes the kit names `verilog vhdl c cpp java go rust js ts python bash sql` (`verilog` uses the SystemVerilog grammar) or any other language id Shiki bundles.

If `shiki` is not installed, or a page is pasted together by hand, the kit falls back to a small highlighter for the twelve kit names: comments, strings, numbers and keywords, in the same colours.

Category is carried by the chunk's stripe and tag, not by token colour.

### Line focus

A focus or `active` entry can narrow to lines inside a chunk, counted from the chunk's first line (not the listing's line numbers, so edits elsewhere do not shift them):

- `ports:2` one line; `ports:2-4` a range; `ports:1,3-4` a list.
- `ports:2@2` only in the second code column of a `code code …` listing. Without `@`, the lines are marked in every code column.

The chunk still becomes active; its other lines fade and the named ones get a band.

### Symbol linking

Every identifier in a listing (outside keywords, comments and strings) is linked to its other occurrences: in any listing on the page, in `code` spans in notes, steps and prose, and in trace column headings. Pointing at one marks them all, with the whole trace column; a click pins the mark until Escape or a click elsewhere. Nothing to author, but it rewards using the exact signal or variable name as a trace heading and inside backticks.

## `<vx-steps>`: walkthrough

Shows one `<vx-step>` at a time with previous/next buttons and arrow keys, and drives the elements named in `for`.

```html
<vx-steps for="src trace">
  <vx-step title="Before the first push"><p>Nothing focused: the opening state.</p></vx-step>
  <vx-step title="Edge 1" focus="ports" row="2"><p>What happens and why.</p></vx-step>
  <vx-trace id="trace">…</vx-trace>
</vx-steps>
```

- `focus` is passed to a `<vx-code>` target (chunk ids, space-separated). `row` is passed to a `<vx-trace>` target. A step without the attribute clears that target.
- Children other than `<vx-step>` stay visible in the panel. Put the trace there: the panel stays pinned while the listing scrolls to the focused chunk.
- Step content is ordinary HTML, so escape `<` and `&` there.
- Each change fires a bubbling `vx-step` event with `detail.index` (1-based) and `detail.step`, for page-specific visuals. A custom element can instead implement `vxStep(detail)` and be listed in `for`.
- One `<vx-steps>` per page: it owns the arrow keys.
- The panel docks to the top (default), bottom, left or right with the four buttons in its bar; `dock="right"` on the element sets the page's default. The grip on its inner edge resizes it (drag, or arrow keys when focused; double-click resets), and the chevron collapses it to its bar. The reader's choice is remembered in `localStorage`. Side docks fall back to the top at 820px wide or less.
- The current step is kept in the address as `#step=4`, so a link opens on that step.
- The bar has a "Show all / Show less" toggle. In the compact state (`is-compact`, the default at 820px wide or less) a trace inside the panel shows only its header and current row, so the pinned panel stays short on a phone.

## `<vx-trace>`: values over time

A table with one row per moment. The current row is marked, later rows are dimmed, and cells that differ from the row above are coloured.

```html
<vx-trace id="trace" caption="State after each rising edge of `wclk`">
<script type="text/plain">
Edge  | wbin | wgray | wfull
reset | 0    | 000   | 0
1     | 1    | 001   | 0
</script>
</vx-trace>
```

The first line is the header; cells are separated by `|`. `row` is the 1-based data row; without it the whole table shows plainly.

Every trace has a Table / Waveform / Both switch; Both puts the two side by side (the waveform drops below the table when the space is too narrow). The waveform is drawn from the same table: one slot per row, one lane per column after the first. A column holding only `0` and `1` is a level line; any other column is a bus with one box per run of equal values. The current row is banded and later slots are dimmed.

A table row and its waveform slot are linked. Pointing at either marks both. A tap or click on either goes to the step whose `row` is that row when the trace is driven by a `<vx-steps>`; where no step has that row (or the trace stands alone) it pins the row instead, outlined in both views and scrolled into view, until it is tapped again or the step changes.

| Attribute | Meaning |
|---|---|
| `view` | `wave` opens on the waveform, `both` on the table and waveform side by side; default `table`. |
| `clock` | A name, e.g. `clock="wclk"`: adds a clock lane with one period per row, rising at the start of each slot. Use it when each row is the state after one rising edge. |

## Not in the kit yet

Waveforms with sub-cycle timing (setup/hold, glitches), memory or array-slot pictures, bit tables, graphs. Build these inline per page (see "Extending" in SKILL.md) until one recurs.
