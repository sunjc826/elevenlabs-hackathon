---
name: visual-explanations
description: Build a learning page as a single self-contained HTML artifact from a shared kit of components - annotated side-by-side code, step-through walkthroughs, value traces. Use when the user asks to explain, visualize, walk through or compare code, a protocol, an algorithm or a concept and a page would teach it better than prose.
---

# Visual explanations

Turn a learning question into one HTML page the user can read and operate. The kit in `kit/` supplies the look and the components; you supply the content. Pages built this way look and behave alike, so the user learns the conventions once.

## Workflow

1. Decide what the page must let the reader do: read a listing beside its explanation, step through an execution, compare two versions. Pick components from [components.md](references/components.md). Use prose only for what no component carries.
2. Write a source page: ordinary HTML using the kit's elements, with the two markers `<!--kit:head-->` (inside `<head>`) and `<!--kit:script-->` (last thing in `<body>`). Start from [examples/async-fifo.src.html](examples/async-fifo.src.html).
3. Save and assemble it: `node scripts/assemble.mjs --save <slug> page.src.html`. This keeps the source and the assembled `index.html` in the repo's `visualizations/<slug>/`, whichever folder the session runs in, and prints the output path. Write the draft source in a scratch location; the script copies it. Reusing a slug overwrites that page, so pick a new one unless you are revising.
4. Look at the result once if a browser is available, then deliver it. Where an artifact publishing tool exists, publish the assembled `index.html` as an artifact; otherwise hand over the file.
5. Add one line to `visualizations/README.md`: the title, today's date (`YYYY-MM-DD`), the slug folder, the artifact link if there is one, and the question it answers. Do not commit unless asked.

`visualizations/` is the user's dump of everything made with the kit: nothing there needs tidying, and page-specific one-off visuals are welcome. Skim it for an earlier page on a nearby subject before starting. To assemble without saving, use `node scripts/assemble.mjs page.src.html page.html`; without Node, paste `kit/kit.css` into a `<style>` and `kit/kit.js` into a `<script>` at the markers. After changing the kit, `node scripts/assemble.mjs --all` rebuilds every saved page.

Assembling also tokenizes the listings with VS Code's grammars when the `shiki` package can be resolved from the script (`pnpm install` at the repo root provides it). Without it the script says so and the page uses the kit's simpler built-in highlighter.

The assembled page loads only Google Fonts from outside and runs no network requests, so it works as a claude.ai artifact and offline.

## Writing the content

- Show the real thing, complete and in order. A listing is unmodified source; explanation goes beside it, never spliced into it.
- Split a listing where the idea changes, not every line. One chunk, one idea, a note of one to three short paragraphs.
- Use category colour for one true distinction that runs through the whole subject (clock domain, thread, caller versus callee, old versus new). Give it a legend. Leave uncategorized what belongs to neither.
- A walkthrough follows one concrete scenario with real values. Each step changes something visible: the focused chunk, the current trace row, or both. Compute the values; do not sketch them.
- The first step of a walkthrough focuses nothing, so the page opens with everything readable.
- When a step is about one statement in a longer chunk, focus its lines (`focus="id:2-3"`) rather than splitting the chunk.
- Head trace columns with the exact names used in the code, so symbol linking ties the column to the listing.
- Put the two or three rules the notes rely on in cards after the listing, not repeated in each note.
- Keep the page's `<title>` and `<h1>` a short name for the subject.

## Extending

When a question needs a visual the kit lacks, write it inline in that page first: plain HTML/SVG plus a small script listening for the `vx-step` event. If the same visual is needed a second time, move it into `kit/` as a component and document it in `components.md`. Style only through the kit's CSS tokens (`--bg`, `--surface`, `--ink`, `--accent`, the `--vx-` category colours and so on, never a literal colour) so every theme keeps working.

For an audio-led, autoplaying explanation use the `narrated-explanations` skill; the kit's elements can be placed inside those decks too.
