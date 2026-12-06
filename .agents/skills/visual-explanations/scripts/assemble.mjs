#!/usr/bin/env node
// Inline the kit into a source page, producing one self-contained HTML file for an artifact.
//   node assemble.mjs <source.html> <output.html>   assemble one page anywhere
//   node assemble.mjs --save <slug> <source.html>   keep it in the repo: visualizations/<slug>/{page.src.html,index.html}
//   node assemble.mjs --all                         rebuild every saved page after a kit change
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// The skill may be reached through a symlink; resolve it so the library is always the repo's.
const here = dirname(realpathSync(fileURLToPath(import.meta.url)))
const kit = join(here, '..', 'kit')
const library = resolve(here, '..', '..', '..', '..', 'visualizations')

const fonts = '<link rel="preconnect" href="https://fonts.googleapis.com">\n'
  + '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
  + '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">'
const parts = {
  '<!--kit:head-->': `${fonts}\n<style>\n${readFileSync(join(kit, 'kit.css'), 'utf8')}</style>`,
  '<!--kit:script-->': `<script>\n${readFileSync(join(kit, 'kit.js'), 'utf8')}</script>`,
}

function assemble(src, out) {
  let page = readFileSync(src, 'utf8')
  if (!/^\s*<!DOCTYPE html>/i.test(page)) throw new Error(`${src}: must begin with <!DOCTYPE html>`)
  if (page.lastIndexOf('<vx-') > page.indexOf('<!--kit:script-->')) {
    throw new Error(`${src}: <!--kit:script--> must come after every <vx-…> element`)
  }
  for (const [marker, content] of Object.entries(parts)) {
    const count = page.split(marker).length - 1
    if (count !== 1) throw new Error(`${src}: expected exactly one ${marker}, found ${count}`)
    page = page.replace(marker, () => content)
  }
  writeFileSync(out, page)
  console.log(`${out}: ${(page.length / 1024).toFixed(1)} KB`)
}

const args = process.argv.slice(2)
if (args[0] === '--save' && args.length === 3) {
  const [, slug, src] = args
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error(`slug "${slug}": use lowercase letters, digits and hyphens`)
  const dir = join(library, slug)
  mkdirSync(dir, { recursive: true })
  const kept = join(dir, 'page.src.html')
  if (resolve(src) !== kept) copyFileSync(src, kept)
  assemble(kept, join(dir, 'index.html'))
} else if (args[0] === '--all' && args.length === 1) {
  for (const slug of existsSync(library) ? readdirSync(library).sort() : []) {
    const kept = join(library, slug, 'page.src.html')
    if (existsSync(kept)) assemble(kept, join(library, slug, 'index.html'))
  }
} else if (args.length === 2 && !args[0].startsWith('--')) {
  assemble(args[0], args[1])
} else {
  console.error('usage: node assemble.mjs <source.html> <output.html>\n       node assemble.mjs --save <slug> <source.html>\n       node assemble.mjs --all')
  process.exit(2)
}
