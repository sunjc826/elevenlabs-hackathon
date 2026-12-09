// Assembles the GitHub Pages site into pages/dist:
//   /                      index of everything published (generated here)
//   /deck/                 the narrated incident deck (incident-deck/dist, built with --base <base>deck/)
//   /visualizations/<n>/   each learning page from visualizations/<n>/index.html
//   /404.html              boots the deck for its own routes, redirects everything else
// Usage: node pages/build.mjs [--base /elevenlabs-hackathon/]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.dirname(here);
const out = path.join(here, 'dist');
const baseArg = process.argv.indexOf('--base');
const base = baseArg > -1 ? process.argv[baseArg + 1] : '/elevenlabs-hackathon/';
if (!/^\/([\w.-]+\/)*$/.test(base)) throw new Error(`--base must look like /name/, got ${base}`);

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inline = s => s.split('`').map((part, i) => (i % 2 ? `<code>${esc(part)}</code>` : esc(part))).join('');
const unescape = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Titles and blurbs come from visualizations/README.md, in its order. A folder the README
// does not list yet still gets a card, from its own <title> and description.
export function readVisualizations(dir) {
  const listed = new Map();
  for (const line of fs.readFileSync(path.join(dir, 'README.md'), 'utf8').split('\n')) {
    const m = line.match(/^- \*\*(.+?)\*\* — \[`([^`/]+)\/`\]\([^)]*\)(?: · \[artifact\]\([^)]*\))? · (.+)$/);
    if (m) listed.set(m[2], { slug: m[2], title: m[1], blurb: m[3].trim() });
  }
  const folders = fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'index.html')))
    .map(e => e.name).sort();
  const unlisted = folders.filter(slug => !listed.has(slug)).map(slug => {
    const html = fs.readFileSync(path.join(dir, slug, 'index.html'), 'utf8');
    const title = (html.match(/<title>([^<]*)<\/title>/) || [, slug])[1];
    const blurb = (html.match(/<meta name="(?:description|claude:search)" content="([^"]*)"/) || [, ''])[1];
    return { slug, title: unescape(title), blurb: unescape(blurb) };
  });
  return [...[...listed.values()].filter(v => folders.includes(v.slug)), ...unlisted];
}

// Same palette, storage key and Auto/Light/Dark cycle as the learning pages' kit, so a choice made
// on either carries to the other (they share an origin, hence localStorage).
const dark = 'color-scheme:dark;--bg:#11151b;--surface:#181d25;--code:#0d1116;--ink:#e2e7ee;--muted:#93a0b1;--line:#2a323d;--accent:#5cc4e6;--deck:#e391d1';
const themeEarly = `<script>try{var t=JSON.parse(localStorage.getItem('vx-theme'));if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}</script>`;
const themeButton = `<script>(function(){var T=['auto','light','dark'],r=document.documentElement,b=document.getElementById('theme'),t=r.dataset.theme||'auto';
function show(){b.textContent='Theme: '+t[0].toUpperCase()+t.slice(1)}
b.addEventListener('click',function(){t=T[(T.indexOf(t)+1)%3];if(t==='auto')delete r.dataset.theme;else r.dataset.theme=t;try{localStorage.setItem('vx-theme',JSON.stringify(t))}catch(e){}show()});
show();b.hidden=false})()</script>`;

function indexPage(items) {
  const card = (href, title, blurb, kind) =>
    `<a class="card" href="${esc(href)}"><span class="kind">${esc(kind)}</span><h3>${inline(title)}</h3><p>${inline(blurb)}</p></a>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Narrated explanations and learning pages</title>
<meta name="description" content="Index of the narrated incident deck and the interactive FPGA learning pages in this repository.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light;--bg:#f3f5f8;--surface:#ffffff;--code:#e9edf2;--ink:#1a2330;--muted:#5a6676;--line:#d5dbe3;--accent:#0a6c8f;--deck:#8b2d76;
--sans:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${dark}}}
:root[data-theme="dark"]{${dark}}
*{box-sizing:border-box}
html,body{margin:0}
body{background:var(--bg);color:var(--ink);font-family:var(--sans);font-size:15px;line-height:1.55}
main{max-width:1080px;margin:0 auto;padding:40px 20px 64px;display:flex;flex-direction:column;gap:32px}
.theme{float:right;margin:4px 0 8px 16px;font:inherit;font-size:12.5px;height:26px;padding:0 9px;border-radius:7px;border:1px solid var(--line);background:var(--surface);color:var(--muted);cursor:pointer}
.theme:hover{border-color:var(--accent);color:var(--accent)}
.theme:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
h1{font-size:28px;font-weight:600;margin:0 0 6px;text-wrap:balance}
header p{margin:0;color:var(--muted);max-width:68ch}
h2{font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0 0 12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
.card{display:flex;flex-direction:column;gap:6px;background:var(--surface);border:1px solid var(--line);border-left:4px solid var(--cat,var(--accent));border-radius:10px;padding:16px 18px;color:inherit;text-decoration:none;transition:border-color .15s,transform .15s}
.card:hover{border-color:var(--cat,var(--accent));transform:translateY(-1px)}
.card:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.card h3{font-size:16px;font-weight:600;margin:0}
.card p{margin:0;font-size:14px;color:var(--muted)}
.kind{font-size:11.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--cat,var(--accent))}
.deck .card{--cat:var(--deck)}
code{font-family:var(--mono);font-size:.87em;background:var(--code);padding:1px 5px;border-radius:4px;color:var(--ink)}
footer{font-size:13px;color:var(--muted)}
footer a{color:inherit}
@media (prefers-reduced-motion:reduce){.card{transition:none}.card:hover{transform:none}}
</style>
${themeEarly}
</head>
<body>
<main>
<header>
<button type="button" class="theme" id="theme" hidden>Theme: Auto</button>
<h1>Narrated explanations and learning pages</h1>
<p>One narrated slide deck and ${items.length} interactive pages on FPGA design. Each opens on its own; use the browser's back button to return here.</p>
</header>
<section class="deck">
<h2>Narrated deck</h2>
<div class="grid">
${card('deck/', 'Opening-burst packet loss', 'A fictional production incident review with per-step narration, evidence and a three-minute recovery. About four minutes, with audio.', 'Slides with narration')}
</div>
</section>
<section>
<h2>FPGA learning pages</h2>
<div class="grid">
${items.map(v => card(`visualizations/${v.slug}/`, v.title, v.blurb, 'Interactive page')).join('\n')}
</div>
</section>
<footer>Source: <a href="https://github.com/sunjc826/elevenlabs-hackathon">github.com/sunjc826/elevenlabs-hackathon</a></footer>
</main>
${themeButton}
</body>
</html>
`;
}

// GitHub Pages serves this one file for every unknown path. Under <base>deck/ it must boot the
// deck, whose router then shows the slide in the URL. The deck used to live at <base> itself, so
// its old slide links are sent to their new place; anything else goes to the index.
function notFoundPage(deckIndex) {
  const guard = `<script>(function(){var b=${JSON.stringify(base)},p=location.pathname;`
    + `if(p.indexOf(b+'deck/')===0)return;`
    + `var r=p.indexOf(b)===0?p.slice(b.length):'';`
    + `location.replace(/^(\\d+|presenter|overview|notes|entry|export|print)(\\/|$)/.test(r)?b+'deck/'+r+location.search+location.hash:b)`
    + `})()</script>`;
  if (!deckIndex.includes('<head>')) throw new Error('deck index.html has no <head> to guard');
  return deckIndex.replace('<head>', `<head>\n${guard}`);
}

export function build() {
  const deck = path.join(repo, 'incident-deck/dist');
  const vizDir = path.join(repo, 'visualizations');
  if (!fs.existsSync(path.join(deck, 'index.html'))) throw new Error('incident-deck/dist is missing: run `pnpm build` in incident-deck first');
  const deckIndex = fs.readFileSync(path.join(deck, 'index.html'), 'utf8');
  if (!deckIndex.includes(`${base}deck/assets/`)) throw new Error(`incident-deck/dist was not built with --base ${base}deck/`);

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.cpSync(deck, path.join(out, 'deck'), { recursive: true });
  // The deck's own fallback files only work at a site root; the root 404.html replaces them.
  for (const f of ['404.html', '_redirects']) fs.rmSync(path.join(out, 'deck', f), { force: true });

  const items = readVisualizations(vizDir);
  for (const v of items) {
    fs.mkdirSync(path.join(out, 'visualizations', v.slug), { recursive: true });
    fs.copyFileSync(path.join(vizDir, v.slug, 'index.html'), path.join(out, 'visualizations', v.slug, 'index.html'));
  }
  // /visualizations/ has no page of its own; send it to the index.
  fs.writeFileSync(path.join(out, 'visualizations/index.html'),
    '<!DOCTYPE html><meta charset="utf-8"><title>Learning pages</title><meta http-equiv="refresh" content="0; url=../"><a href="../">Index</a>\n');
  fs.writeFileSync(path.join(out, 'index.html'), indexPage(items));
  fs.writeFileSync(path.join(out, '404.html'), notFoundPage(deckIndex));
  console.log(`Pages site: index, deck and ${items.length} learning pages (${items.map(v => v.slug).join(', ')}) in ${path.relative(repo, out)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) build();
