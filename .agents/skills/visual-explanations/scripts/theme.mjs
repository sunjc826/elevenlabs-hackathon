#!/usr/bin/env node
// Print a kit theme block made from a VS Code theme that Shiki bundles:
//   node theme.mjs <shiki-theme-id> [name] [label]      e.g.  node theme.mjs monokai
//   node theme.mjs --tokens <shiki-theme-id>            only the --tk- syntax colours
// Paste the block into kit/themes.css. The syntax colours (--tk-*) are the theme's own, one per kind
// in kinds.mjs. The page colours are a starting point worked out from the theme's editor colours:
// check them by eye, and choose the seven --vx- category colours from the theme's palette.
import { KINDS, styleOf } from './kinds.mjs'

const args = process.argv.slice(2)
const tokensOnly = args[0] === '--tokens'
if (tokensOnly) args.shift()
const [id, name = id, label = name.replace(/(^|-)(\w)/g, (_, dash, c) => (dash ? ' ' : '') + c.toUpperCase())] = args
if (!id) { console.error('usage: node theme.mjs [--tokens] <shiki-theme-id> [name] [label]'); process.exit(2) }
const shiki = await import('shiki')
if (!(id in shiki.bundledThemes)) { console.error(`"${id}" is not a theme Shiki bundles. Known: ${Object.keys(shiki.bundledThemes).join(' ')}`); process.exit(2) }
const theme = (await shiki.createHighlighter({ themes: [id], langs: [] })).getTheme(id)

const hex = c => c.toLowerCase().replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3').slice(0, 7)
const rgb = c => [1, 3, 5].map(i => parseInt(hex(c).slice(i, i + 2), 16))
const mix = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')
const fg = hex(theme.fg), bg = hex(theme.bg)

const tokens = Object.entries(KINDS).map(([kind, [scope]]) => {
  const { color, fontStyle } = styleOf(theme, scope)
  // A kind the theme leaves alone takes the page's text colour.
  return `--tk-${kind}:${color && hex(color) !== fg ? hex(color) : 'var(--ink)'}` + (/\bitalic\b/.test(fontStyle || '') ? `;--tk-${kind}-fs:italic` : '')
}).join(';')
if (tokensOnly) { console.log(tokens); process.exit(0) }

const side = hex(theme.colors?.['sideBar.background'] || bg)
const page = side === bg ? mix(bg, theme.type === 'dark' ? '#000000' : '#808080', 0.12) : side
const chrome = {
  '--vx-theme-name': JSON.stringify(label), 'color-scheme': theme.type,
  '--bg': page, '--surface': mix(page, fg, 0.05), '--code': bg, '--ink': fg, '--muted': mix(fg, page, 0.35),
  '--line': mix(page, fg, 0.16), '--hover': mix(page, fg, 0.1), '--accent': styleOf(theme, 'entity.name.function').color || fg,
}
console.log(`:root[data-theme="${name}"]{${Object.entries(chrome).map(([k, v]) => `${k}:${v}`).join(';')};`)
console.log('--vx-teal:;--vx-magenta:;--vx-amber:;--vx-green:;--vx-blue:;--vx-red:;--vx-violet:;')
console.log(`${tokens}}`)
