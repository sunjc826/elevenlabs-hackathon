#!/usr/bin/env node
// Inline the kit into a source page, producing one self-contained HTML file for an artifact.
//   node assemble.mjs <source.html> <output.html>   assemble one page anywhere
//   node assemble.mjs --save <slug> <source.html>   keep it in the repo: visualizations/<slug>/{page.src.html,index.html}
//   node assemble.mjs --all                         rebuild every saved page after a kit change
// With the `shiki` package installed, listings are also tokenized here, at build time, with VS Code's
// own grammars. The page receives tokens named by kind (kinds.mjs) and stays dependency-free; the
// colours come from whichever theme of kit/themes.css is active, so no theme is baked into a page.
// Without it the page falls back to the kit's small keyword highlighter.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { kindOf } from './kinds.mjs'

// The skill may be reached through a symlink; resolve it so the library is always the repo's.
const here = dirname(realpathSync(fileURLToPath(import.meta.url)))
const kit = join(here, '..', 'kit')
const library = resolve(here, '..', '..', '..', '..', 'visualizations')

const fonts = '<link rel="preconnect" href="https://fonts.googleapis.com">\n'
  + '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
  + '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">'
const kitScript = readFileSync(join(kit, 'kit.js'), 'utf8')
const kitStyle = readFileSync(join(kit, 'themes.css'), 'utf8') + readFileSync(join(kit, 'kit.css'), 'utf8')

// The listing parser lives in kit.js; run that file here (it stops before touching the DOM) to share it.
const sandbox = {}
vm.runInNewContext(kitScript, sandbox)
const { parseListing } = sandbox.vxKit

// Kit language names -> Shiki grammar ids. Any other id Shiki bundles is passed through.
const GRAMMAR = { verilog: 'system-verilog', sv: 'system-verilog', systemverilog: 'system-verilog', 'c++': 'cpp', js: 'javascript', ts: 'typescript', py: 'python', sh: 'bash', shell: 'bash', golang: 'go' }
// Text under these TextMate scopes is never a symbol to link: the deepest scope decides,
// except comments and strings, which win anywhere in the stack.
const NOT_A_SYMBOL = /^(keyword|storage|constant\.numeric|constant\.language|punctuation|support\.type)\b/
let shiki
try { shiki = await import('shiki') } catch { console.warn('shiki is not installed: pages keep the fallback keyword highlighter (pnpm install at the repo root adds it)') }
let highlighter

// Tokenize one whole code column (every chunk joined, so multi-line constructs keep their state).
// Returns one flat [text, n, …] array per line, or null. n = 2 * k + (1 if not linkable), where k is 0
// for plain text and otherwise 1 + the index of the token's kind in `kinds`, which grows as kinds turn up.
async function tokenize(code, lang, kinds) {
  const id = GRAMMAR[lang] || lang
  if (!shiki || !id || !(id in shiki.bundledLanguages)) return null
  // The theme only satisfies Shiki; nothing of it reaches the page.
  highlighter ??= await shiki.createHighlighter({ themes: ['light-plus'], langs: [] })
  await highlighter.loadLanguage(id)
  const scoped = highlighter.codeToTokensBase(code, { lang: id, theme: 'light-plus', includeExplanation: 'scopeName' })
  const lines = code.split('\n')
  if (scoped.length !== lines.length) return null
  return scoped.map(tokens => {
    const out = []
    for (const piece of tokens.flatMap(token => token.explanation)) {
      const scopes = piece.scopes.map(s => s.scopeName)
      const kind = kindOf(scopes)
      if (kind && !kinds.includes(kind)) kinds.push(kind)
      const fixed = scopes.some(s => /^(comment|string)\b/.test(s)) || NOT_A_SYMBOL.test(scopes.at(-1))
      const n = (kind ? kinds.indexOf(kind) + 1 : 0) * 2 + (fixed ? 1 : 0)
      if (out.length && out.at(-1) === n) out[out.length - 2] += piece.content
      else out.push(piece.content, n)
    }
    return out
  })
}

// A chunk headed "§ … @path" is an excerpt of that file (path relative to the source page). Check that it is:
// every non-blank line of the chunk must occur in the file, in order, ignoring only runs of spaces.
// Returns the listing's files and, per backed chunk (1-based), the file line each chunk line sits on.
function backing(chunks, column, dir, page) {
  const squeeze = line => line.trim().replace(/\s+/g, ' ')
  const files = {}, placed = {}
  chunks.forEach((chunk, n) => {
    if (!chunk.src) return
    const label = `${page}: chunk ${n + 1}${chunk.tag ? ` "${chunk.tag}"` : ''}`
    if (isAbsolute(chunk.src) || chunk.src.split(/[\\/]/).includes('..')) throw new Error(`${label}: @${chunk.src} must be a path inside the page's folder`)
    if (!files[chunk.src]) {
      const path = join(dir, chunk.src)
      if (!existsSync(path)) throw new Error(`${label}: backing file ${path} does not exist`)
      files[chunk.src] = { lines: readFileSync(path, 'utf8').replace(/\s+$/, '').split('\n') }
    }
    const lines = files[chunk.src].lines
    let cursor = 0
    const at = (chunk.cells[column] || []).map(line => {
      if (!line.trim()) return 0
      const found = lines.findIndex((l, i) => i >= cursor && squeeze(l) === squeeze(line))
      if (found < 0) {
        const where = lines.some(l => squeeze(l) === squeeze(line)) ? `after line ${cursor} (it occurs earlier: the chunk's lines must keep the file's order)` : 'anywhere'
        throw new Error(`${label}: "${line.trim()}" is not in ${chunk.src} ${where}`)
      }
      cursor = found + 1
      return cursor
    })
    // A blank line of the chunk is numbered when the file is blank at that place too.
    at.forEach((n, k) => { if (!n && at[k - 1] && lines[at[k - 1]] !== undefined && !lines[at[k - 1]].trim()) at[k] = at[k - 1] + 1 })
    placed[n + 1] = { file: chunk.src, at }
  })
  return { files, chunks: placed }
}

// Add a token block to every <vx-code>.
async function pretokenize(page, src) {
  const listings = [...page.matchAll(/<vx-code\b([^>]*)>\s*<script type="text\/plain">([\s\S]*?)<\/script>/g)]
  const sources = new Set()
  let out = '', last = 0, count = 0
  for (const m of listings) {
    const attr = name => (m[1].match(new RegExp(`\\b${name}="([^"]*)"`)) || [])[1]
    const columns = (attr('columns') || 'code note').trim().split(/\s+/)
    const langs = (attr('lang') || '').trim().split(/\s+/)
    const { chunks } = parseListing(m[2])
    const cols = []
    columns.forEach((kind, i) => {
      if (kind !== 'code') return
      const lang = langs[Math.min(cols.length, langs.length - 1)] || ''
      cols.push({ lang, code: chunks.flatMap(c => c.cells[i] || []).join('\n') })
    })
    const tokens = [], kinds = []
    for (const col of cols) tokens.push(await tokenize(col.code, col.lang, kinds))
    out += page.slice(last, m.index + m[0].length)
    last = m.index + m[0].length
    const backed = backing(chunks, columns.indexOf('code'), dirname(src), src)
    if (Object.keys(backed.chunks).length) {
      backed.kinds = []
      for (const [name, file] of Object.entries(backed.files)) {
        file.tokens = await tokenize(file.lines.join('\n'), cols[0].lang, backed.kinds)
        sources.add(name)
      }
      out += `\n<script type="application/json" data-vx-sources>${JSON.stringify(backed).replace(/</g, '\\u003c')}</script>`
    }
    if (tokens.some(Boolean)) {
      count++
      // "<" is escaped so no token text can close the script element.
      out += `\n<script type="application/json" data-vx-tokens>${JSON.stringify({ kinds, cols: tokens }).replace(/</g, '\\u003c')}</script>`
    }
  }
  return { page: out + page.slice(last), count, sources: [...sources] }
}

async function assemble(src, out) {
  let page = readFileSync(src, 'utf8')
  if (!/^\s*<!DOCTYPE html>/i.test(page)) throw new Error(`${src}: must begin with <!DOCTYPE html>`)
  if (page.lastIndexOf('<vx-') > page.indexOf('<!--kit:script-->')) {
    throw new Error(`${src}: <!--kit:script--> must come after every <vx-…> element`)
  }
  const tokens = await pretokenize(page, src)
  page = tokens.page
  const parts = {
    '<!--kit:head-->': `${fonts}\n<style>\n${kitStyle}</style>`,
    '<!--kit:script-->': `<script>\n${kitScript}</script>`,
  }
  for (const [marker, content] of Object.entries(parts)) {
    const count = page.split(marker).length - 1
    if (count !== 1) throw new Error(`${src}: expected exactly one ${marker}, found ${count}`)
    page = page.replace(marker, () => content)
  }
  writeFileSync(out, page)
  console.log(`${out}: ${(page.length / 1024).toFixed(1)} KB${tokens.count ? `, ${tokens.count} listing${tokens.count > 1 ? 's' : ''} highlighted` : ''}${tokens.sources.length ? `, ${tokens.sources.length} backing file${tokens.sources.length > 1 ? 's' : ''} checked` : ''}`)
  return tokens.sources
}

const args = process.argv.slice(2)
if (args[0] === '--save' && args.length === 3) {
  const [, slug, src] = args
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error(`slug "${slug}": use lowercase letters, digits and hyphens`)
  const dir = join(library, slug)
  mkdirSync(dir, { recursive: true })
  const kept = join(dir, 'page.src.html')
  if (resolve(src) !== kept) {
    // Backing files travel with the page: find them beside the draft, keep them beside the saved source.
    const page = readFileSync(src, 'utf8')
    for (const m of page.matchAll(/<vx-code\b[^>]*>\s*<script type="text\/plain">([\s\S]*?)<\/script>/g)) {
      for (const { src: name } of parseListing(m[1]).chunks) {
        const from = join(dirname(resolve(src)), name)
        if (!name || isAbsolute(name) || name.split(/[\\/]/).includes('..') || !existsSync(from)) continue
        mkdirSync(dirname(join(dir, name)), { recursive: true })
        copyFileSync(from, join(dir, name))
      }
    }
    copyFileSync(src, kept)
  }
  await assemble(kept, join(dir, 'index.html'))
} else if (args[0] === '--all' && args.length === 1) {
  for (const slug of existsSync(library) ? readdirSync(library).sort() : []) {
    const kept = join(library, slug, 'page.src.html')
    if (existsSync(kept)) await assemble(kept, join(library, slug, 'index.html'))
  }
} else if (args.length === 2 && !args[0].startsWith('--')) {
  await assemble(args[0], args[1])
} else {
  console.error('usage: node assemble.mjs <source.html> <output.html>\n       node assemble.mjs --save <slug> <source.html>\n       node assemble.mjs --all')
  process.exit(2)
}
