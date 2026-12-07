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

Plain building blocks: `.vx-prose` (running text at reading width), `.vx-cards` (a grid; an optional `<h2>` then one `<div><h3>…</h3><p>…</p></div>` per card).

## `<vx-code>`: annotated listing

Code on the left, its explanation on the right, one grid row per chunk. Line numbers run continuously.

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
- `§§` separates the cells of a chunk, in column order.
- Code cells are kept exactly, blank lines included. Note cells are paragraphs separated by blank lines.

Attributes:

| Attribute | Meaning |
|---|---|
| `lang` | Highlighting: `verilog vhdl c cpp java go rust js ts python bash sql`. Only keywords and comments are styled. One value per code column, space-separated. |
| `keywords` | Extra space-separated keywords for this listing. |
| `columns` | Default `code note`. Any sequence, e.g. `code code note` to compare two versions with a shared note, or `code code`. |
| `heads` | Column headings separated by `\|`, e.g. `heads="Verilog\|VHDL\|What changes"`. |
| `start` | First line number (default 1). |
| `active` | Chunk ids or 1-based chunk numbers to emphasize; the rest dim. Usually set by `<vx-steps>`. |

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

## Not in the kit yet

Waveform/timing diagrams, memory or array-slot pictures, bit tables, graphs. Build these inline per page (see "Extending" in SKILL.md) until one recurs.
