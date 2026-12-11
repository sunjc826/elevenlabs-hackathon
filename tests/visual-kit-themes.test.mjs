import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { KINDS, kindOf } from '../.agents/skills/visual-explanations/scripts/kinds.mjs';

const kit = new URL('../.agents/skills/visual-explanations/kit/', import.meta.url);
const themes = readFileSync(new URL('themes.css', kit), 'utf8');
const css = readFileSync(new URL('kit.css', kit), 'utf8');
const kinds = Object.keys(KINDS);
const PAGE = ['color-scheme', '--bg', '--surface', '--code', '--ink', '--muted', '--line', '--hover', '--accent',
  ...['teal', 'magenta', 'amber', 'green', 'blue', 'red', 'violet'].map(c => `--vx-${c}`)];
// Every block of declarations in themes.css, keyed by its selector.
const blocks = new Map([...themes.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(:root[^{]*)\{([^{}]*)\}/g)].map(m => [m[1], m[2]]));
const declared = body => new Set(body.split(';').map(d => d.split(':')[0].trim()).filter(Boolean));

test('every theme names every page colour and every syntax kind', () => {
  const full = [...blocks].filter(([selector]) => selector !== ':root[data-theme="light"]');
  assert.ok(full.length >= 9, 'light, dark twice, and the named themes');
  for (const [selector, body] of full) {
    const has = declared(body);
    for (const name of [...PAGE, ...kinds.map(k => `--tk-${k}`)]) assert.ok(has.has(name), `${selector} lacks ${name}`);
    for (const name of has) if (name.startsWith('--tk-')) assert.ok(kinds.includes(name.slice(5).replace(/-fs$/, '')), `${selector}: ${name} is not a kind`);
    if (selector.startsWith(':root[data-theme')) assert.ok(has.has('--vx-theme-name'), `${selector} has no --vx-theme-name, so no menu entry`);
  }
});

test('Auto in a dark system is the Dark theme', () => {
  const strip = body => body.replace(/--vx-theme-name:"[^"]*";/, '');
  assert.equal(blocks.get(':root:not([data-theme])'), strip(blocks.get(':root[data-theme="dark"]')));
});

test('kit.css colours every kind from its named token', () => {
  for (const kind of kinds) assert.ok(css.includes(`.tk-${kind}{color:var(--tk-${kind});`), `no rule for .tk-${kind}`);
});

test('scopes resolve to kinds by the innermost scope that has one', () => {
  assert.equal(kindOf(['source.js', 'keyword.control.flow.js']), 'control');
  assert.equal(kindOf(['source.shell', 'string.unquoted.argument', 'constant.other.option']), 'option');
  assert.equal(kindOf(['source.c', 'string.quoted.double.c', 'punctuation.definition.string.begin.c']), 'string');
  assert.equal(kindOf(['source.c', 'string.quoted.double.c', 'constant.character.escape.c']), 'escape');
  assert.equal(kindOf(['source.tcl']), null);
});

test('saved pages carry the current themes and hold no colours of their own', () => {
  const dir = new URL('../visualizations/', import.meta.url);
  for (const slug of readdirSync(dir)) {
    const file = new URL(`${slug}/index.html`, dir);
    if (!existsSync(file)) continue;
    const page = readFileSync(file, 'utf8');
    assert.ok(page.includes(themes), `${slug}: rebuild with assemble.mjs --all`);
    for (const m of page.matchAll(/<script type="application\/json" data-vx-tokens>([\s\S]*?)<\/script>/g)) {
      for (const kind of JSON.parse(m[1]).kinds) assert.ok(kinds.includes(kind), `${slug}: unknown kind ${kind}`);
    }
  }
});
