// Assembles the GitHub Pages site into pages/dist:
//   /                      index of everything published (generated here)
//   /deck/                 the narrated incident deck (incident-deck/dist, built with --base <base>deck/)
//   /visualizations/<n>/   each learning page from visualizations/<n>/index.html
//   /404.html              boots the deck for its own routes, redirects everything else
//   /manifest.webmanifest, /sw.js, /icons/   the installable, offline-capable app (pages/pwa.mjs)
// Usage: node pages/build.mjs [--base /elevenlabs-hackathon/]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { APP, pwaHead, injectHead, writePwa } from './pwa.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.dirname(here);
const out = path.join(here, 'dist');
const baseArg = process.argv.indexOf('--base');
const base = baseArg > -1 ? process.argv[baseArg + 1] : '/elevenlabs-hackathon/';
if (!/^\/([\w.-]+\/)*$/.test(base)) throw new Error(`--base must look like /name/, got ${base}`);

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inline = s => s.split('`').map((part, i) => (i % 2 ? `<code>${esc(part)}</code>` : esc(part))).join('');
const unescape = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// The day a folder first entered the repository, for pages the README gives no date. Needs full
// history, which a shallow CI checkout lacks, so the README date is the one to rely on.
function firstCommitDate(dir) {
  try {
    const days = execFileSync('git', ['log', '--diff-filter=A', '--format=%as', '--', dir], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n');
    return /^\d{4}-\d{2}-\d{2}$/.test(days.at(-1)) ? days.at(-1) : null;
  } catch { return null; }
}

// Titles, dates and blurbs come from visualizations/README.md, in its order. A folder the README
// does not list yet still gets a card, from its own <title> and description.
export function readVisualizations(dir) {
  const listed = new Map();
  for (const line of fs.readFileSync(path.join(dir, 'README.md'), 'utf8').split('\n')) {
    const m = line.match(/^- \*\*(.+?)\*\* — (?:(\d{4}-\d{2}-\d{2}) · )?\[`([^`/]+)\/`\]\([^)]*\)(?: · \[artifact\]\([^)]*\))? · (.+)$/);
    if (m) listed.set(m[3], { slug: m[3], title: m[1], date: m[2] || null, blurb: m[4].trim() });
  }
  const folders = fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'index.html')))
    .map(e => e.name).sort();
  const unlisted = folders.filter(slug => !listed.has(slug)).map(slug => {
    const html = fs.readFileSync(path.join(dir, slug, 'index.html'), 'utf8');
    const title = (html.match(/<title>([^<]*)<\/title>/) || [, slug])[1];
    const blurb = (html.match(/<meta name="(?:description|claude:search)" content="([^"]*)"/) || [, ''])[1];
    return { slug, title: unescape(title), date: null, blurb: unescape(blurb) };
  });
  return [...[...listed.values()].filter(v => folders.includes(v.slug)), ...unlisted]
    .map(v => ({ ...v, date: v.date || firstCommitDate(path.join(dir, v.slug)) }));
}

// The learning pages' own themes and storage key, so a choice made on either carries to the other
// (they share an origin, hence localStorage). The menu lists whatever themes.css defines.
const themesFile = path.join(repo, '.agents/skills/visual-explanations/kit/themes.css');
const themes = fs.readFileSync(themesFile, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').trim();
const themeNames = [...themes.matchAll(/^:root\[data-theme="([\w-]+)"\]\{--vx-theme-name:"([^"]+)"/gm)].map(m => [m[1], m[2]]);
if (themeNames.length < 2) throw new Error(`no themes found in ${themesFile}`);
// Runs in <head>, before first paint: restore the stored theme and view so neither flashes.
const early = `<script>(function(){var r=document.documentElement,g=function(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){}};
var t=g('vx-theme');if(${JSON.stringify(themeNames.map(t => t[0]))}.indexOf(t)>-1)r.dataset.theme=t;
var v=g('index-view');r.dataset.view=v==='timeline'||v==='list'?v:'cards'})()</script>`;
const late = `<script>(function(){
var r=document.documentElement,put=function(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}},get=function(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){}};
var b=document.getElementById('theme');b.value=r.dataset.theme||'auto';
b.addEventListener('change',function(){var t=b.value;if(t==='auto')delete r.dataset.theme;else r.dataset.theme=t;put('vx-theme',t)});
// View switch: all three views are in the page; the root's data-view picks the one CSS shows.
var views=document.querySelectorAll('[data-set-view]');
function showView(){views.forEach(function(x){x.setAttribute('aria-pressed',String(x.dataset.setView===r.dataset.view))})}
views.forEach(function(x){x.addEventListener('click',function(){r.dataset.view=x.dataset.setView;put('index-view',r.dataset.view);showView()})});
showView();
// List sort: rows carry data-name and data-date; undated rows stay last in either direction.
var body=document.querySelector('.list tbody'),heads=document.querySelectorAll('[data-sort]'),sort=get('index-sort');
if(!sort||!/^(date|name)$/.test(sort.by)||!/^(asc|desc)$/.test(sort.dir))sort={by:'date',dir:'desc'};
function applySort(){
var rows=[].slice.call(body.rows),d=sort.dir==='asc'?1:-1;
var byName=function(a,c){return a.dataset.name.localeCompare(c.dataset.name,'en',{sensitivity:'base',numeric:true})};
rows.sort(function(a,c){if(sort.by==='name')return d*byName(a,c);
var x=a.dataset.date,y=c.dataset.date;if(!x||!y)return x?-1:y?1:byName(a,c);
return x===y?byName(a,c):d*(x<y?-1:1)});
rows.forEach(function(x){body.appendChild(x)});
heads.forEach(function(h){h.closest('th').setAttribute('aria-sort',h.dataset.sort===sort.by?(sort.dir==='asc'?'ascending':'descending'):'none')})}
heads.forEach(function(h){h.addEventListener('click',function(){
sort=h.dataset.sort===sort.by?{by:sort.by,dir:sort.dir==='asc'?'desc':'asc'}:{by:h.dataset.sort,dir:h.dataset.sort==='date'?'desc':'asc'};
put('index-sort',sort);applySort()})});
applySort();
// Install button, only while not installed. Chromium hands over a prompt to show; Safari on iOS has
// none, so there the button shows where the Add to Home Screen command is.
var ins=document.getElementById('install'),tip=document.getElementById('install-tip'),ask=null;
var installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
var ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
addEventListener('beforeinstallprompt',function(e){e.preventDefault();ask=e;if(!installed)ins.hidden=false});
addEventListener('appinstalled',function(){ask=null;ins.hidden=true;tip.hidden=true});
if(ios&&!installed)ins.hidden=false;
ins.addEventListener('click',function(){
if(!ask){tip.hidden=!tip.hidden;return}
ask.prompt();ask.userChoice.then(function(){ask=null;ins.hidden=true})});
document.getElementById('tools').hidden=false})()</script>`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const when = iso => (iso ? `<time datetime="${iso}">${day(iso)}</time>` : '<span class="undated">Undated</span>');

// The deck is the one entry that is not a folder under visualizations/, so it is described here.
const DECK = { href: 'deck/', title: 'Opening-burst packet loss', date: '2026-11-10', deck: true, kind: 'Slides with narration',
  blurb: 'A fictional production incident review with per-step narration, evidence and a three-minute recovery. About four minutes, with audio.' };

function indexPage(items) {
  const pages = items.map(v => ({ href: `visualizations/${v.slug}/`, title: v.title, date: v.date, kind: 'Interactive page', blurb: v.blurb }));
  const all = [DECK, ...pages];
  const card = (e, dated) =>
    `<a class="card${e.deck ? ' is-deck' : ''}" href="${esc(e.href)}"><span class="kind">${esc(e.kind)}${dated ? ` · ${when(e.date)}` : ''}</span><h3>${inline(e.title)}</h3><p>${inline(e.blurb)}</p></a>`;
  // Timeline: one stop per day, newest first, anything undated at the end.
  const days = [...new Set(all.map(e => e.date || ''))].sort((a, b) => (!a || !b ? (a ? -1 : 1) : a < b ? 1 : -1));
  const stop = d => `<li><h2>${when(d || null)}</h2><div class="grid">\n${all.filter(e => (e.date || '') === d).map(e => card(e)).join('\n')}\n</div></li>`;
  const row = e => `<tr class="${e.deck ? 'is-deck' : ''}" data-name="${esc(e.title.replace(/`/g, ''))}" data-date="${e.date || ''}">`
    + `<td><a href="${esc(e.href)}">${inline(e.title)}</a><p>${inline(e.blurb)}</p></td><td class="kind">${esc(e.kind)}</td><td class="date">${when(e.date)}</td></tr>`;
  const sorter = (by, label) => `<button type="button" data-sort="${by}">${label}</button>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${APP.name}: narrated explanations and learning pages</title>
<meta name="description" content="Index of the narrated incident deck and the interactive FPGA learning pages in this repository.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>
${themes}
:root{--deck:var(--vx-magenta);--sans:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace}
*{box-sizing:border-box}
html,body{margin:0}
body{background:var(--bg);color:var(--ink);font-family:var(--sans);font-size:15px;line-height:1.55}
main{max-width:1080px;margin:0 auto;padding:40px 20px 64px;display:flex;flex-direction:column;gap:32px}
.tools{float:right;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin:4px 0 8px 16px}
.seg{display:inline-flex}
.seg button{border-radius:0;margin-left:-1px}
.seg button:first-child{border-radius:7px 0 0 7px;margin-left:0}
.seg button:last-child{border-radius:0 7px 7px 0}
.seg button[aria-pressed="true"]{color:var(--accent);border-color:var(--accent);background:var(--code);position:relative}
.tools button,.tools select{font:inherit;font-size:12.5px;height:26px;padding:0 9px;border-radius:7px;border:1px solid var(--line);background:var(--surface);color:var(--muted);cursor:pointer}
.tools button:hover,.tools select:hover{border-color:var(--accent);color:var(--accent)}
.tools #install{color:var(--accent);border-color:var(--accent);font-weight:500}
header .install-tip{clear:both;margin:0 0 12px;padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:var(--surface);font-size:13.5px;max-width:none}
[hidden]{display:none!important}
.tools button:focus-visible,.tools select:focus-visible{outline:2px solid var(--accent);outline-offset:2px;position:relative}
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
.is-deck{--cat:var(--deck)}
.kind time,.kind .undated{color:var(--muted);font-weight:500}
/* Views: every view is in the page; the root's data-view (cards when unset) shows one. */
.view{display:none}
:root:not([data-view]) .view-cards,:root[data-view="cards"] .view-cards,:root[data-view="timeline"] .view-timeline,:root[data-view="list"] .view-list{display:flex;flex-direction:column;gap:32px}
/* Timeline: a rail down the left with a dot per day */
.timeline{list-style:none;margin:0;padding:0 0 0 22px;border-left:2px solid var(--line);display:flex;flex-direction:column;gap:28px}
.timeline li{position:relative}
.timeline li::before{content:"";position:absolute;left:-29px;top:3px;width:8px;height:8px;border-radius:50%;background:var(--bg);border:2px solid var(--accent)}
.timeline h2{color:var(--ink)}
/* List: a sortable table */
.list-wrap{border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--surface)}
.list{width:100%;border-collapse:collapse}
.list th{text-align:left;padding:0;border-bottom:1px solid var(--line);font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.list th>span,.list th button{display:block;padding:9px 14px}
.list th button{font:inherit;letter-spacing:inherit;text-transform:inherit;color:inherit;background:none;border:0;width:100%;text-align:left;cursor:pointer}
.list th button:hover{color:var(--accent)}
.list th button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.list th button::after{content:"";display:inline-block;margin-left:6px;border:4px solid transparent;vertical-align:middle}
.list th[aria-sort="ascending"] button::after{border-bottom-color:currentColor;transform:translateY(-3px)}
.list th[aria-sort="descending"] button::after{border-top-color:currentColor;transform:translateY(2px)}
.list th[aria-sort]:not([aria-sort="none"]) button{color:var(--accent)}
.list td{padding:11px 14px;border-top:1px solid var(--line);vertical-align:top}
.list tbody tr:first-child td{border-top:0}
.list td:first-child{border-left:4px solid var(--cat,var(--accent))}
.list td a{font-weight:600;font-size:15px;color:inherit;text-decoration:none}
.list td a:hover{color:var(--accent);text-decoration:underline}
.list td a:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:3px}
.list td p{margin:2px 0 0;font-size:13.5px;color:var(--muted);max-width:76ch}
.list td.kind,.list td.date{white-space:nowrap;font-size:13px;letter-spacing:0;text-transform:none;font-weight:400;color:var(--muted);font-variant-numeric:tabular-nums}
@media (max-width:640px){.tools{float:none;justify-content:flex-start;margin:0 0 14px}.list th:nth-child(2),.list td.kind{display:none}}
code{font-family:var(--mono);font-size:.87em;background:var(--code);padding:1px 5px;border-radius:4px;color:var(--ink)}
footer{font-size:13px;color:var(--muted)}
footer a{color:inherit}
@media (prefers-reduced-motion:reduce){.card{transition:none}.card:hover{transform:none}}
</style>
${early}
${pwaHead(base)}
</head>
<body>
<main>
<header>
<div class="tools" id="tools" hidden>
<button type="button" id="install" hidden>Install app</button>
<span class="seg" role="group" aria-label="View"><button type="button" data-set-view="cards">Cards</button><button type="button" data-set-view="timeline">Timeline</button><button type="button" data-set-view="list">List</button></span>
<select id="theme" aria-label="Theme"><option value="auto">Theme: Auto</option>${themeNames.map(([id, name]) => `<option value="${id}">${esc(name)}</option>`).join('')}</select>
</div>
<p class="install-tip" id="install-tip" role="status" hidden>To install on this device: tap Share, then <b>Add to Home Screen</b>.</p>
<h1>${APP.name}</h1>
<p>Explanations taken one step at a time. One narrated slide deck and ${items.length} interactive pages on FPGA design. Each opens on its own; use the browser's back button to return here. Installed as an app, everything here also works offline.</p>
</header>
<div class="view view-cards">
<section>
<h2>Narrated deck</h2>
<div class="grid">
${card(DECK)}
</div>
</section>
<section>
<h2>FPGA learning pages</h2>
<div class="grid">
${pages.map(e => card(e)).join('\n')}
</div>
</section>
</div>
<div class="view view-timeline">
<ol class="timeline">
${days.map(stop).join('\n')}
</ol>
</div>
<div class="view view-list">
<div class="list-wrap">
<table class="list">
<thead><tr><th aria-sort="none">${sorter('name', 'Name')}</th><th><span>Kind</span></th><th aria-sort="descending">${sorter('date', 'Date')}</th></tr></thead>
<tbody>
${[...all].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(row).join('\n')}
</tbody>
</table>
</div>
</div>
<footer>Source: <a href="https://github.com/sunjc826/elevenlabs-hackathon">github.com/sunjc826/elevenlabs-hackathon</a></footer>
</main>
${late}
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
  // The deck's own controls sit bottom left, so its link back to the index goes top left.
  const deckIndex = injectHead(fs.readFileSync(path.join(deck, 'index.html'), 'utf8'), pwaHead(base, { home: 'top' }));
  if (!deckIndex.includes(`${base}deck/assets/`)) throw new Error(`incident-deck/dist was not built with --base ${base}deck/`);

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.cpSync(deck, path.join(out, 'deck'), { recursive: true });
  // The deck's own fallback files only work at a site root; the root 404.html replaces them.
  for (const f of ['404.html', '_redirects']) fs.rmSync(path.join(out, 'deck', f), { force: true });
  fs.writeFileSync(path.join(out, 'deck/index.html'), deckIndex);

  const items = readVisualizations(vizDir);
  for (const v of items) {
    fs.mkdirSync(path.join(out, 'visualizations', v.slug), { recursive: true });
    fs.writeFileSync(path.join(out, 'visualizations', v.slug, 'index.html'),
      injectHead(fs.readFileSync(path.join(vizDir, v.slug, 'index.html'), 'utf8'), pwaHead(base, { home: 'bottom' })));
  }
  // /visualizations/ has no page of its own; send it to the index.
  fs.writeFileSync(path.join(out, 'visualizations/index.html'),
    '<!DOCTYPE html><meta charset="utf-8"><title>Learning pages</title><meta http-equiv="refresh" content="0; url=../"><a href="../">Index</a>\n');
  fs.writeFileSync(path.join(out, 'index.html'), indexPage(items));
  fs.writeFileSync(path.join(out, '404.html'), notFoundPage(deckIndex));
  // Offline copy: everything published, except narration clips the deck no longer plays.
  const played = new Set(JSON.stringify(JSON.parse(fs.readFileSync(path.join(repo, 'incident-deck/generated/manifest.json'), 'utf8'))).match(/audio\/[\w.-]+\.mp3/g) || []);
  const app = writePwa(out, base, { skip: rel => rel.startsWith('deck/audio/') && !played.has(rel.slice('deck/'.length)) });
  console.log(`Offline copy: ${app.files} files, ${(app.bytes / 1048576).toFixed(1)} MB`);
  console.log(`Pages site: index, deck and ${items.length} learning pages (${items.map(v => v.slug).join(', ')}) in ${path.relative(repo, out)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) build();
