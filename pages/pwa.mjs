// Makes the assembled Pages site installable and usable offline: a web app manifest, icons, a
// service worker that stores every published page, and the <head> tags that tie each page to them.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// The app's name, as shown on a home screen and in the index page's heading.
export const APP = {
  name: 'Stepwise',
  description: 'FPGA design and a production incident, explained one step at a time: interactive pages and a narrated deck.',
  background: '#10212b',
};
const ICONS = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'icon.svg'];

// Tags for a page's <head>. `home` ('top' or 'bottom', the corner it sits in) adds a link back to
// the index that only shows in the installed app, where there is no browser back button.
export function pwaHead(base, { home = null } = {}) {
  const tags = [
    `<link rel="manifest" href="${base}manifest.webmanifest">`,
    `<meta name="theme-color" content="${APP.background}">`,
    `<link rel="icon" type="image/svg+xml" href="${base}icons/icon.svg">`,
    `<link rel="apple-touch-icon" href="${base}icons/apple-touch-icon.png">`,
    `<meta name="apple-mobile-web-app-title" content="${APP.name}">`,
    `<script>if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register(${JSON.stringify(`${base}sw.js`)},{scope:${JSON.stringify(base)}}).catch(function(){})})</script>`,
  ];
  if (home) tags.push(
    `<style>.pwa-home{display:none}@media (display-mode:standalone){.pwa-home{display:block;position:fixed;z-index:2147483000;left:max(10px,env(safe-area-inset-left));${home}:max(10px,env(safe-area-inset-${home}));padding:5px 11px;border-radius:999px;font:500 12.5px/1.4 system-ui,sans-serif;color:#e8f1f5;background:rgba(16,33,43,.88);border:1px solid rgba(255,255,255,.22);text-decoration:none}.pwa-home:focus-visible{outline:2px solid #4fc3e0;outline-offset:2px}}@media print{.pwa-home{display:none}}</style>`,
    `<script>addEventListener('DOMContentLoaded',function(){var a=document.createElement('a');a.className='pwa-home';a.href=${JSON.stringify(base)};a.textContent='\\u2190 ${APP.name}';a.setAttribute('aria-label','Back to the ${APP.name} index');document.body.appendChild(a)})</script>`,
  );
  return tags.join('\n');
}

export function injectHead(html, tags) {
  if (!html.includes('</head>')) throw new Error('page has no </head> to add the app tags before');
  return html.replace('</head>', `${tags}\n</head>`);
}

function walk(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(dir, `${rel}${e.name}/`) : [`${rel}${e.name}`]);
}

// Writes the manifest, icons and service worker into the finished site. Call it last: the worker
// lists every file already there. `skip(rel)` leaves a file out of the offline copy.
export function writePwa(out, base, { skip = () => false } = {}) {
  fs.mkdirSync(path.join(out, 'icons'), { recursive: true });
  for (const f of ICONS) fs.copyFileSync(path.join(here, 'pwa', f), path.join(out, 'icons', f));
  const icon = (file, size, purpose) => ({ src: `icons/${file}`, sizes: `${size}x${size}`, type: 'image/png', purpose });
  fs.writeFileSync(path.join(out, 'manifest.webmanifest'), `${JSON.stringify({
    id: base,
    name: APP.name,
    short_name: APP.name,
    description: APP.description,
    start_url: base,
    scope: base,
    display: 'standalone',
    background_color: APP.background,
    theme_color: APP.background,
    icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')],
    shortcuts: [{ name: 'Narrated incident deck', url: `${base}deck/` }],
  }, null, 2)}\n`);

  const precache = {};
  let bytes = 0;
  for (const rel of walk(out).sort()) {
    // 404.html is only ever served by GitHub for unknown paths; the redirect stub needs the network anyway.
    if (rel === '404.html' || rel === 'sw.js' || rel === 'visualizations/index.html' || skip(rel)) continue;
    const data = fs.readFileSync(path.join(out, rel));
    bytes += data.length;
    const key = rel.endsWith('index.html') ? rel.slice(0, -'index.html'.length) : rel;
    precache[key] = crypto.createHash('sha256').update(data).digest('hex').slice(0, 12);
  }
  const sw = fs.readFileSync(path.join(here, 'pwa/sw.js'), 'utf8');
  for (const token of ["'__BASE__'", "'__PRECACHE__'"]) if (!sw.includes(token)) throw new Error(`pages/pwa/sw.js lost its ${token} placeholder`);
  fs.writeFileSync(path.join(out, 'sw.js'), sw.replace("'__BASE__'", JSON.stringify(base)).replace("'__PRECACHE__'", JSON.stringify(precache)));
  return { files: Object.keys(precache).length, bytes };
}
