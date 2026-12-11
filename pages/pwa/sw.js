// Service worker for the Pages site. pages/build.mjs fills in the two constants below.
// PRECACHE maps a path relative to the site root ('' is the index, 'deck/' the deck) to a content hash.
// Each file is stored under <path>?v=<hash>, so a new deploy downloads only the files that changed.
const BASE = '__BASE__';
const PRECACHE = '__PRECACHE__';
const CACHE = 'stepwise-v1';
const FONTS = 'stepwise-fonts-v1';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

const keyOf = rel => `${BASE}${rel}?v=${PRECACHE[rel]}`;
// A request's precache entry, if it has one. Folders are listed as 'name/'; deck slide routes
// (deck/3, deck/presenter/2 ...) are all served by the deck's one page.
function entryFor(url, isNavigation) {
  if (!url.pathname.startsWith(BASE)) return null;
  let rel = decodeURI(url.pathname.slice(BASE.length));
  if (rel.endsWith('index.html')) rel = rel.slice(0, -'index.html'.length);
  if (rel in PRECACHE) return rel;
  if (`${rel}/` in PRECACHE) return `${rel}/`;
  if (isNavigation && rel.startsWith('deck/')) return 'deck/';
  return null;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const have = new Set((await cache.keys()).map(r => r.url));
    const missing = Object.keys(PRECACHE).filter(rel => !have.has(new URL(keyOf(rel), self.location.origin).href));
    // A few at a time: the deck's narration is several megabytes.
    const queue = [...missing];
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let rel = queue.shift(); rel !== undefined; rel = queue.shift()) {
        const res = await fetch(BASE + rel, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`precache ${rel}: ${res.status}`);
        await cache.put(keyOf(rel), res);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const keep = new Set(Object.keys(PRECACHE).map(rel => new URL(keyOf(rel), self.location.origin).href));
    await Promise.all((await cache.keys()).filter(r => !keep.has(r.url)).map(r => cache.delete(r)));
    await self.clients.claim();
  })());
});

// Safari only plays audio from a 206 answer to its Range request, so cut the cached file to the range asked for.
async function ranged(res, header) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!m || (!m[1] && !m[2])) return res;
  const body = await res.arrayBuffer();
  const size = body.byteLength;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  const headers = new Headers(res.headers);
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(body.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers });
}

async function fromCache(rel, request) {
  const res = await (await caches.open(CACHE)).match(keyOf(rel));
  if (!res) return null;
  const range = request.headers.get('range');
  return range ? ranged(res, range) : res;
}

// Pages: the network first, so a new deploy shows at once; the stored copy when offline or after 4 s of waiting.
async function page(request, rel) {
  let timer;
  const slow = new Promise(resolve => { timer = setTimeout(resolve, 4000, null); });
  const net = fetch(request).then(res => (res.ok || !rel ? res : null), () => null);
  const first = await Promise.race([net, slow]);
  clearTimeout(timer);
  if (first) return first;
  const stored = rel === null ? null : await fromCache(rel, request);
  return stored || (await net) || (await fromCache('', request)) || Response.error();
}

// Fonts: the stored copy at once, refreshed in the background.
async function font(event) {
  const cache = await caches.open(FONTS);
  const stored = await cache.match(event.request);
  const net = fetch(event.request).then(res => {
    if (res.ok || res.type === 'opaque') return cache.put(event.request, res.clone()).then(() => res);
    return res;
  });
  if (!stored) return net;
  event.waitUntil(net.catch(() => {}));
  return stored;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (FONT_HOSTS.includes(url.hostname)) return event.respondWith(font(event));
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  const nav = request.mode === 'navigate';
  const rel = entryFor(url, nav);
  if (nav) return event.respondWith(page(request, rel));
  if (rel === null) return;
  event.respondWith(fromCache(rel, request).then(res => res || fetch(request)));
});
