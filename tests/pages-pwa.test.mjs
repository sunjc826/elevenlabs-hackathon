import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP, pwaHead, injectHead, writePwa } from '../pages/pwa.mjs';

test('the offline copy lists each published file once, by content hash', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pwa-'));
  try {
    for (const [rel, body] of Object.entries({
      'index.html': 'index', '404.html': 'fallback', 'deck/index.html': 'deck', 'deck/audio/used.mp3': 'a', 'deck/audio/old.mp3': 'b',
      'visualizations/index.html': 'redirect', 'visualizations/skid-buffer/index.html': 'page',
    })) {
      fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true });
      fs.writeFileSync(path.join(out, rel), body);
    }
    const { files } = writePwa(out, '/site/', { skip: rel => rel === 'deck/audio/old.mp3' });
    const sw = fs.readFileSync(path.join(out, 'sw.js'), 'utf8');
    assert.ok(!sw.includes('__BASE__') && !sw.includes('__PRECACHE__'));
    assert.match(sw, /const BASE = "\/site\/";/);
    const precache = JSON.parse(sw.match(/const PRECACHE = (\{.*\});/)[1]);
    assert.equal(Object.keys(precache).length, files);
    for (const key of ['', 'deck/', 'deck/audio/used.mp3', 'visualizations/skid-buffer/', 'manifest.webmanifest', 'icons/icon-192.png']) assert.match(precache[key], /^[0-9a-f]{12}$/, key);
    for (const key of ['404.html', 'sw.js', 'deck/audio/old.mp3', 'visualizations/', 'index.html']) assert.ok(!(key in precache), key);

    const manifest = JSON.parse(fs.readFileSync(path.join(out, 'manifest.webmanifest'), 'utf8'));
    assert.equal(manifest.name, APP.name);
    assert.equal(manifest.start_url, '/site/');
    assert.equal(manifest.scope, '/site/');
    for (const icon of manifest.icons) assert.ok(fs.existsSync(path.join(out, icon.src)), icon.src);
    assert.ok(manifest.icons.some(i => i.purpose === 'maskable'));
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('head tags point at the site root and register the worker for it', () => {
  const html = injectHead('<html><head><title>x</title></head><body></body></html>', pwaHead('/site/', { home: 'bottom' }));
  assert.match(html, /<link rel="manifest" href="\/site\/manifest\.webmanifest">/);
  assert.match(html, /register\("\/site\/sw\.js",\{scope:"\/site\/"\}\)/);
  assert.match(html, /pwa-home/);
  assert.ok(!pwaHead('/site/').includes('pwa-home'));
  assert.throws(() => injectHead('<p>no head</p>', 'x'));
});
