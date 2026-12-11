// Visual-explanations kit. Dependency-free custom elements; inline this at the END of <body>,
// after the elements it upgrades, so their children are already parsed.
(() => {
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

  // Inline markup for notes: `code`, **strong**, *em*, ^sup^. Code spans are left untouched.
  const inline = s => s.split('`').map((part, i) => i % 2
    ? `<code>${esc(part)}</code>`
    : esc(part)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>')
      .replace(/\^([^^\s]+)\^/g, '<sup>$1</sup>')).join('')
  const paragraphs = lines => lines.join('\n').trim().split(/\n\s*\n/).filter(Boolean)
    .map(p => `<p>${inline(p.replace(/\s*\n\s*/g, ' '))}</p>`).join('')

  const clean = text => text.replace(/^\s*\n/, '').replace(/\s+$/, '')
  const source = el => {
    const holder = el.querySelector(':scope > script[type="text/plain"]')
    return clean(holder ? holder.textContent : el.textContent)
  }
  const IDENT = /[A-Za-z_$][\w$]*/g

  // The § format of a <vx-code> listing: legend entries, then chunks of cells.
  const parseListing = raw => {
    const legend = [], chunks = []
    let cur = null, m
    for (const line of clean(raw).split('\n')) {
      if ((m = line.match(/^§legend\s+(\S+)\s+(\S+)\s+(.*)$/))) legend.push({ key: m[1], hue: m[2], label: m[3] })
      else if (line.trim() === '§§') { if (cur) cur.cells.push([]) }
      else if ((m = line.match(/^§change\s+(.*)$/))) { if (cur) cur.change = m[1].trim() }
      else if ((m = line.match(/^§(?:\s+(.*))?$/))) {
        const [left, ...tag] = (m[1] || '').split('|')
        cur = { cat: '', id: '', src: '', change: '', tag: tag.join('|').trim(), cells: [[]] }
        for (const word of left.trim().split(/\s+/).filter(Boolean)) {
          if (word[0] === '#') cur.id = word.slice(1)
          else if (word[0] === '@') cur.src = word.slice(1)
          else if (word !== '-') cur.cat = word
        }
        chunks.push(cur)
      } else if (cur) cur.cells[cur.cells.length - 1].push(line)
    }
    return { legend, chunks }
  }
  // assemble.mjs loads this file outside a browser to share the parser; stop before the elements.
  if (typeof customElements === 'undefined') { globalThis.vxKit = { parseListing }; return }

  const root = document.documentElement
  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage may be blocked */ } },
  }

  // ---- scrolling: hover effects pause until the page has been still for a moment ----
  // Content moving under a still pointer changes what is hovered, and every change restyles and
  // repaints while the page is trying to scroll. kit.css and symbol linking both check this flag.
  let scrolling = 0
  const scrollEnd = new Set()
  addEventListener('scroll', () => {
    if (!scrolling) root.classList.add('vx-scrolling')
    clearTimeout(scrolling)
    scrolling = setTimeout(() => { scrolling = 0; root.classList.remove('vx-scrolling'); for (const f of scrollEnd) f() }, 120)
  }, { passive: true, capture: true })

  // ---- code rendering ----
  // A token is a span with class "tk-<kind>": the kind names what the code is, the theme colours it (see themes.css).
  // Identifiers outside keywords, comments and strings become .vx-id spans, which symbol linking uses.
  const wrap = (text, cls) => cls ? `<span class="tk-${cls}">${esc(text)}</span>` : esc(text)
  const ident = (word, cls) => `<span class="${cls ? `tk-${cls} ` : ''}vx-id" data-s="${esc(word)}">${esc(word)}</span>`
  const linked = (text, cls, isKw) => {
    let html = '', last = 0
    for (const m of text.matchAll(IDENT)) {
      html += wrap(text.slice(last, m.index), cls) + (isKw(m[0]) ? wrap(m[0], 'keyword') : ident(m[0], cls))
      last = m.index + m[0].length
    }
    return html + wrap(text.slice(last), cls)
  }
  // Tokens made at build time by assemble.mjs: a flat [text, n, text, n, …] per line,
  // where n = 2 * (1 + index into the block's list of kinds, 0 for plain text) + (1 if the text must not be symbol-linked).
  const renderTokens = (line, isKw, kinds) => {
    let html = ''
    for (let i = 0; i < line.length; i += 2) {
      const cls = kinds[(line[i + 1] >> 1) - 1] || ''
      html += line[i + 1] & 1 ? wrap(line[i], cls) : linked(line[i], cls, isKw)
    }
    return html
  }

  // Fallback highlighter, used when a page was assembled without build-time tokens:
  // comments, strings, numbers and keywords only.
  const cLike = 'if else for while do return switch case break continue default struct enum static const void int char long short unsigned signed float double sizeof typedef union goto extern inline volatile'
  const jsLike = 'const let var function return if else for while do class extends new this import export from default async await try catch finally throw typeof instanceof null undefined true false switch case break continue yield of in'
  const LANGS = {
    verilog: { line: ['//'], block: true, sized: true, kw: 'module endmodule input output inout wire reg logic parameter localparam assign always always_ff always_comb always_latch initial begin end if else case endcase for generate endgenerate posedge negedge or function endfunction task endtask integer genvar typedef enum struct packed' },
    vhdl: { line: ['--'], nocase: true, kw: 'entity architecture is of begin end port map generic signal variable constant process if then else elsif case when others for loop in out inout downto to library use component type subtype function procedure return and or not xor rising_edge falling_edge' },
    c: { line: ['//'], block: true, kw: cLike },
    cpp: { line: ['//'], block: true, kw: cLike + ' class namespace template typename public private protected virtual override auto using new delete nullptr constexpr noexcept try catch throw bool true false this operator' },
    java: { line: ['//'], block: true, kw: cLike + ' class interface extends implements public private protected final abstract new this super import package try catch finally throw throws boolean true false null synchronized instanceof' },
    go: { line: ['//'], block: true, kw: 'func package import var const type struct interface map chan go defer select return if else for range switch case default break continue fallthrough nil true false' },
    rust: { line: ['//'], block: true, kw: 'fn let mut const static struct enum impl trait pub use mod crate self Self super match if else for while loop in return break continue as where type unsafe async await move ref dyn true false' },
    js: { line: ['//'], block: true, single: true, kw: jsLike },
    ts: { line: ['//'], block: true, single: true, kw: jsLike + ' interface type enum implements readonly public private protected as keyof namespace declare abstract' },
    python: { line: ['#'], single: true, kw: 'def class return if elif else for while in not and or is None True False import from as with try except finally raise lambda yield async await pass break continue global nonlocal assert del' },
    bash: { line: ['#'], single: true, kw: 'if then else elif fi for while until do done case esac in function return local export readonly declare set unset shift exit' },
    sql: { line: ['--'], block: true, single: true, nocase: true, kw: 'select from where group by having order limit offset insert into values update set delete create table index view drop alter add join left right inner outer full cross on as and or not null is in exists between like distinct union all case when then else end with primary key foreign references default' },
  }
  const ALIAS = { sv: 'verilog', systemverilog: 'verilog', 'c++': 'cpp', javascript: 'js', typescript: 'ts', py: 'python', sh: 'bash', shell: 'bash', golang: 'go' }
  const tokenizers = new Map()
  const tokenizer = (name, extra) => {
    const key = name + '|' + (extra || '')
    if (tokenizers.has(key)) return tokenizers.get(key)
    const lang = LANGS[ALIAS[name] || name] || {}
    const words = ((lang.kw || '') + ' ' + (extra || '')).split(/\s+/).filter(Boolean)
    const kw = new Set(lang.nocase ? words.map(w => w.toLowerCase()) : words)
    const rx = v => v.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&')
    const comment = [lang.block && '\\/\\*[\\s\\S]*?\\*\\/', ...(lang.line || []).map(l => rx(l) + '.*')].filter(Boolean)
    const string = ['"(?:\\\\.|[^"\\\\\\n])*"', lang.single && "'(?:\\\\.|[^'\\\\\\n])*'"].filter(Boolean)
    const number = '\\b\\d[\\w.]*' + (lang.sized ? "(?:'[sS]?[bBoOdDhH][\\w?]+)?|'[sS]?[bBoOdDhH][\\w?]+" : '')
    const re = new RegExp(`(${comment.join('|') || '(?!)'})|(${string.join('|')})|(${number})|([A-Za-z_$][\\w$]*)`, 'g')
    const t = { re, isKw: w => kw.has(lang.nocase ? w.toLowerCase() : w) }
    tokenizers.set(key, t)
    return t
  }
  // Returns one HTML string per source line.
  const highlight = (text, name, extra) => {
    const { re, isKw } = tokenizer(name, extra)
    const lines = ['']
    const put = (s, cls) => s.split('\n').forEach((piece, i) => {
      if (i) lines.push('')
      if (piece) lines[lines.length - 1] += cls === 'id' ? ident(piece, '') : wrap(piece, cls)
    })
    let last = 0
    for (const m of text.matchAll(re)) {
      put(text.slice(last, m.index))
      put(m[0], m[1] ? 'comment' : m[2] ? 'string' : m[3] ? 'number' : isKw(m[4]) ? 'keyword' : 'id')
      last = m.index + m[0].length
    }
    put(text.slice(last))
    return lines
  }

  const HUES = ['teal', 'magenta', 'amber', 'green', 'blue', 'red', 'violet']
  const hueStyle = hue => HUES.includes(hue) ? ` style="--cat:var(--vx-${hue})"` : ''

  // ---- <vx-code>: a listing split into chunks, each beside its explanation ----
  class VxCode extends HTMLElement {
    static observedAttributes = ['active']
    connectedCallback() { if (!this._built) { this._built = true; this.build() } }
    attributeChangedCallback() { if (this._built) this.applyActive() }

    build() {
      const columns = (this.getAttribute('columns') || 'code note').trim().split(/\s+/)
      const langs = (this.getAttribute('lang') || '').trim().split(/\s+/)
      const heads = this.hasAttribute('heads') ? this.getAttribute('heads').split('|') : null
      const extra = this.getAttribute('keywords')
      const { legend, chunks } = parseListing(source(this))
      // Build-time tokens, one list of lines per code column (null where the language had no grammar).
      let tokens = [], kinds = []
      const holder = this.querySelector(':scope > script[data-vx-tokens]')
      if (holder) try { ({ cols: tokens = [], kinds = [] } = JSON.parse(holder.textContent)) } catch { tokens = [] }
      // Backing files, checked and embedded by assemble.mjs: the full text of each file a chunk names
      // with @path, and for each such chunk the file line every one of its lines sits on.
      let backing = { files: {}, chunks: {} }
      const kept = this.querySelector(':scope > script[data-vx-sources]')
      if (kept) try { backing = JSON.parse(kept.textContent) } catch { /* no full views */ }
      this._backing = backing
      this._lang = langs[0] || ''
      this._extra = extra
      const extraSet = new Set((extra || '').split(/\s+/).filter(Boolean))
      const cursors = []
      const hueOf = cat => (legend.find(l => l.key === cat) || { hue: cat }).hue
      const counters = columns.map(() => Number(this.getAttribute('start') || 1))
      const grid = columns.map(c => c === 'code' ? `minmax(0,${columns.length > 2 ? 1.2 : 1.5}fr)` : 'minmax(0,1fr)').join(' ')

      let html = ''
      if (legend.length) html += `<div class="vx-legend">${legend.map(l => `<span${hueStyle(l.hue)}><i></i>${inline(l.label)}</span>`).join('')}</div>`
      html += `<div class="vx-listing" role="group" style="--vx-cols:${grid}">`
      if (heads) html += `<div class="vx-row vx-heads">${columns.map((_, i) => `<div class="vx-cell">${esc((heads[i] || '').trim())}</div>`).join('')}</div>`
      chunks.forEach((chunk, n) => {
        let codeIndex = 0, tagged = false
        html += `<div class="vx-row" data-n="${n + 1}" data-id="${esc(chunk.id)}"${hueStyle(hueOf(chunk.cat))}>`
        columns.forEach((kind, i) => {
          const lines = chunk.cells[i] || []
          if (kind === 'code') {
            const pre = tokens[codeIndex]
            const at = cursors[codeIndex] || 0
            const rendered = !lines.length ? []
              : pre ? lines.map((_, k) => renderTokens(pre[at + k] || [], w => extraSet.has(w), kinds))
              : highlight(lines.join('\n'), langs[Math.min(codeIndex, langs.length - 1)] || '', extra)
            cursors[codeIndex] = at + lines.length
            codeIndex++
            // A chunk backed by a file shows that file's line numbers, and can open the file around itself.
            const back = codeIndex === 1 && backing.chunks[n + 1]
            const bar = codeIndex === 1 && (chunk.change || back)
              ? `<div class="vx-codebar">${chunk.change ? `<span class="vx-change">${inline(chunk.change)}</span>` : ''}${back ? `<button type="button" class="vx-full" aria-expanded="false" data-file="${esc(back.file)}"></button>` : ''}</div>` : ''
            const body = rendered.map((l, k) => `<span class="vx-l" data-n="${back ? back.at[k] || '' : counters[i]++}" data-k="${k + 1}">${l}</span>`).join('')
            html += `<div class="vx-cell vx-codecell" data-col="${codeIndex}">${bar}<div class="vx-snippet">${body}</div></div>`
          } else {
            const tag = !tagged && chunk.tag ? `<span class="vx-tag">${inline(chunk.tag)}</span>` : ''
            tagged = true
            html += `<div class="vx-cell vx-note">${tag}${paragraphs(lines)}</div>`
          }
        })
        html += '</div>'
      })
      this.innerHTML = html + '</div>'
      for (const button of this.querySelectorAll('.vx-full')) {
        this.labelFull(button)
        button.addEventListener('click', () => this.toggleFull(button))
      }
      this.applyActive()
    }

    labelFull(button) {
      const open = button.getAttribute('aria-expanded') === 'true'
      button.textContent = open ? 'Back to the snippet' : `Show in ${button.dataset.file.split('/').pop()}`
    }

    // Swap a chunk's snippet for the whole backing file, the snippet's own lines lit and the rest dimmed.
    // The snippet's first line stays where it is on screen, so the file opens around what was being read.
    toggleFull(button) {
      const cell = button.closest('.vx-codecell'), row = cell.closest('.vx-row')
      const snippet = cell.querySelector('.vx-snippet')
      const open = button.getAttribute('aria-expanded') !== 'true'
      let full = cell.querySelector('.vx-file')
      const anchor = () => (open ? snippet.querySelector('.vx-l') : full.querySelector('.is-shown')) || cell
      const before = anchor().getBoundingClientRect().top
      if (open && !full) {
        const { file, at } = this._backing.chunks[row.dataset.n]
        const { lines, tokens } = this._backing.files[file]
        const extraSet = new Set((this._extra || '').split(/\s+/).filter(Boolean))
        const rendered = tokens ? tokens.map(t => renderTokens(t, w => extraSet.has(w), this._backing.kinds || [])) : highlight(lines.join('\n'), this._lang, this._extra)
        const k = new Map(at.map((n, i) => [n, i + 1]))
        full = document.createElement('div')
        full.className = 'vx-file'
        full.innerHTML = rendered.map((l, i) => k.has(i + 1)
          ? `<span class="vx-l is-shown" data-n="${i + 1}" data-k="${k.get(i + 1)}">${l}</span>`
          : `<span class="vx-l is-context" data-n="${i + 1}">${l}</span>`).join('')
        cell.append(full)
      }
      snippet.hidden = open
      full.hidden = !open
      button.setAttribute('aria-expanded', open)
      this.labelFull(button)
      this.applyActive()
      const after = (open ? full.querySelector('.is-shown') || cell : snippet.querySelector('.vx-l') || cell).getBoundingClientRect().top
      scrollBy({ top: after - before, behavior: 'instant' })
    }

    // active="id other:3-5 third:2,4@2": chunk ids or numbers, optionally with lines counted
    // inside the chunk, optionally limited to the nth code column.
    applyActive() {
      const wanted = (this.getAttribute('active') || '').trim().split(/\s+/).filter(Boolean).map(spec => {
        const [, key, list, col] = spec.match(/^(.*?)(?::([\d,-]+))?(?:@(\d+))?$/)
        let lines = null
        if (list) {
          lines = new Set()
          for (const part of list.split(',')) {
            const [from, to = from] = part.split('-').map(Number)
            for (let k = from; k <= to; k++) lines.add(k)
          }
        }
        return { key, lines, col }
      })
      let first = null
      for (const row of this.querySelectorAll('.vx-row[data-n]')) {
        const hits = wanted.filter(w => w.key === row.dataset.n || (row.dataset.id && w.key === row.dataset.id))
        const byLine = hits.filter(h => h.lines)
        row.classList.toggle('is-active', hits.length > 0)
        row.classList.toggle('has-lines', byLine.length > 0)
        if (byLine.length || row.querySelector('.is-line')) {
          for (const l of row.querySelectorAll('.vx-l')) {
            l.classList.toggle('is-line', byLine.some(h => (!h.col || h.col === l.closest('.vx-codecell').dataset.col) && h.lines.has(Number(l.dataset.k))))
          }
        }
        if (hits.length && !first) first = row
      }
      this.classList.toggle('has-active', !!first)
      if (first && this._scroll) {
        // Keep the focus inside the part of the viewport a docked <vx-steps> panel leaves free; move only when needed.
        const panel = document.querySelector('vx-steps')
        const inset = panel && panel.insets ? panel.insets() : { top: 0, bottom: 0 }
        const top = 12 + inset.top, bottom = innerHeight - 12 - inset.bottom
        let r = first.getBoundingClientRect(), lead = 0
        const line = [...first.querySelectorAll('.is-line')].find(l => l.offsetParent)
        if (line && r.height > bottom - top) { r = line.getBoundingClientRect(); lead = 48 }
        if (r.top < top || r.bottom > bottom) scrollBy({ top: r.top - top - lead, behavior: 'smooth' })
      }
      this._scroll = false
    }

    // Called by <vx-steps>: a step's focus="id other-id" picks the active chunks.
    vxStep({ step, initial }) {
      this._scroll = !initial
      const focus = step.getAttribute('focus')
      if (focus) this.setAttribute('active', focus); else this.removeAttribute('active')
    }
  }

  // ---- <vx-trace>: a table of values, one row per moment; the current row is marked ----
  // view="wave" draws the same table as a timing diagram: one lane per column, one slot per row;
  // view="both" puts the two side by side. A row and its waveform slot are one thing: pointing at
  // either marks both, and a tap goes to the step that shows it (or, with no such step, pins it).
  const VIEWS = { table: 'Table', wave: 'Waveform', both: 'Both' }
  let traceCount = 0
  const plain = s => s.replace(/[`*^]/g, '')
  class VxTrace extends HTMLElement {
    static observedAttributes = ['row', 'view']
    connectedCallback() { if (!this._built) { this._built = true; this.build() } }
    attributeChangedCallback(name) { if (this._built) { if (name === 'view') this.applyView(); else this.applyRow() } }

    build() {
      const rows = source(this).split('\n').filter(l => l.trim()).map(l => l.split('|').map(c => c.trim()))
      const [head, ...body] = rows
      this._head = head
      this._body = body
      this._syms = []
      const caption = this.getAttribute('caption')
      this.innerHTML = `<div class="vx-trace-top">${caption ? `<div class="vx-trace-caption">${inline(caption)}</div>` : ''}<span class="vx-trace-modes" role="group" aria-label="Show as">${Object.entries(VIEWS).map(([v, label]) => `<button type="button" class="vx-trace-view" data-view="${v}">${label}</button>`).join('')}</span></div>`
        + '<div class="vx-trace-views"><div class="vx-trace-wrap vx-trace-table"><table>'
        + `<thead><tr>${head.map(h => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead><tbody>`
        + body.map((r, i) => `<tr>${r.map((c, j) => `<td${i && j && body[i - 1][j] !== c ? ' class="is-changed"' : ''}>${inline(c)}</td>`).join('')}</tr>`).join('')
        + '</tbody></table></div><div class="vx-trace-wrap vx-trace-wave" hidden></div></div>'
      this.querySelector('.vx-trace-modes').addEventListener('click', e => {
        const b = e.target.closest('button')
        if (b) this.setAttribute('view', b.dataset.view)
      })
      // Which data row (1-based) an event is over: a table row, or a slot of the waveform.
      const rowAt = e => {
        const tr = e.target.closest('tbody tr')
        if (tr) return tr.sectionRowIndex + 1
        const svg = e.target.closest('.vx-wave')
        if (!svg || !this._wave) return 0
        const i = Math.floor((e.clientX - svg.getBoundingClientRect().left - this._wave.gutter) / this._wave.cw)
        return i >= 0 && i < this._body.length ? i + 1 : 0
      }
      this.addEventListener('click', e => {
        const row = rowAt(e)
        if (!row) return
        // Driven by a stepper that has a step for this row: go there. Otherwise pin the row; a second tap releases it.
        for (const steps of document.querySelectorAll('vx-steps')) {
          if (!this.id || !(steps.getAttribute('for') || '').split(/\s+/).includes(this.id) || !steps.steps) continue
          const i = steps.steps.findIndex(st => Number(st.getAttribute('row')) === row)
          if (i >= 0) { this._pick = 0; steps.go(i); return }
        }
        this._pick = this._pick === row ? 0 : row
        this.mark(e.target.closest('tbody') ? 'wave' : 'table')
      })
      // Touch has no hover; there a tap does the marking.
      this.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') return
        const row = rowAt(e)
        if (row !== this._hot) { this._hot = row; this.mark() }
      })
      this.addEventListener('pointerleave', () => { if (this._hot) { this._hot = 0; this.mark() } })
      this.applyView()
    }

    get view() { const v = this.getAttribute('view'); return v in VIEWS ? v : 'table' }

    applyView() {
      const view = this.view
      this.dataset.view = view
      this.querySelector('.vx-trace-table').hidden = view === 'wave'
      this.querySelector('.vx-trace-wave').hidden = view === 'table'
      for (const b of this.querySelectorAll('.vx-trace-view')) b.setAttribute('aria-pressed', String(b.dataset.view === view))
      if (view !== 'table' && !this._wave) this.drawWave()
      this.applyRow()
    }

    // Marks the pinned and pointed-at rows in the table and on the waveform. reveal names the view to scroll
    // the pinned row into sight in: the one that was not tapped.
    mark(reveal) {
      const pick = this._pick || 0, hot = this._hot || 0
      this.querySelectorAll('tbody tr').forEach((tr, i) => {
        tr.classList.toggle('is-picked', pick === i + 1)
        tr.classList.toggle('is-hot', hot === i + 1)
      })
      if (reveal === 'table' && pick && this.view !== 'wave') this.querySelector('tbody').rows[pick - 1].scrollIntoView({ block: 'nearest', inline: 'nearest' })
      if (!this._wave || this.view === 'table') return
      const { gutter, cw } = this._wave
      for (const [cls, row] of [['.vx-wave-pick', pick], ['.vx-wave-hot', hot]]) {
        const rect = this.querySelector(cls)
        rect.setAttribute('visibility', row ? 'visible' : 'hidden')
        if (row) rect.setAttribute('x', gutter + (row - 1) * cw)
      }
      if (reveal === 'wave' && pick) this.showSlot(pick)
    }

    showSlot(row) {
      const { gutter, cw } = this._wave
      const wrap = this.querySelector('.vx-trace-wave'), x = gutter + (row - 1) * cw
      if (x - gutter < wrap.scrollLeft || x + cw > wrap.scrollLeft + wrap.clientWidth) wrap.scrollLeft = x - gutter
    }

    // Columns holding only 0 and 1 become a level line; anything else becomes a bus,
    // one box per run of equal values, labelled in its first slot. clock="name" adds a clock lane with one period per row.
    drawWave() {
      const head = this._head, body = this._body, n = body.length
      const lanes = head.slice(1).map((h, j) => {
        const vals = body.map(r => r[j + 1] ?? '')
        return { name: plain(h), sym: this._syms[j + 1], vals, bit: vals.every(v => v === '0' || v === '1') }
      })
      const clock = this.getAttribute('clock')
      if (clock) lanes.unshift({ name: clock, clock: true, vals: [] })
      const CH = 7, LH = 28, TOP = 22
      const longest = Math.max(...body.map(r => plain(r[0] || '').length), ...lanes.filter(l => !l.bit).flatMap(l => l.vals.map(v => plain(v).length)))
      const cw = Math.min(150, Math.max(46, 18 + CH * longest))
      const gutter = 16 + CH * Math.max(...lanes.map(l => l.name.length))
      const W = gutter + cw * n + 2, H = TOP + LH * lanes.length + 4
      const id = 'vx-wave-' + ++traceCount
      let grid = '', labels = '', names = '', signals = ''
      for (let i = 0; i <= n; i++) grid += `M${gutter + i * cw} ${TOP - 4}V${H}`
      body.forEach((r, i) => { labels += `<text class="vx-wave-t" x="${gutter + (i + .5) * cw}" y="13" text-anchor="middle">${esc(plain(r[0] || ''))}</text>` })
      lanes.forEach((lane, k) => {
        const y = TOP + k * LH, hi = y + 5, lo = y + LH - 6, mid = (hi + lo) / 2
        names += `<text class="vx-wave-name" x="${gutter - 10}" y="${mid + 4}" text-anchor="end"${lane.sym ? ` data-s="${esc(lane.sym)}"` : ''}>${esc(lane.name)}</text>`
        if (lane.clock) {
          let d = `M${gutter} ${lo}`
          for (let i = 0; i < n; i++) d += `V${hi}H${gutter + (i + .5) * cw}V${lo}H${gutter + (i + 1) * cw}`
          signals += `<path class="vx-wave-clk" d="${d}"/>`
        } else if (lane.bit) {
          const level = v => v === '1' ? hi : lo
          let d = `M${gutter} ${level(lane.vals[0])}`
          lane.vals.forEach((v, i) => { d += `${i && v !== lane.vals[i - 1] ? `V${level(v)}` : ''}H${gutter + (i + 1) * cw}` })
          signals += `<path class="vx-wave-bit" d="${d}"/>`
        } else {
          for (let s = 0, e; s < n; s = e) {
            for (e = s + 1; e < n && lane.vals[e] === lane.vals[s]; e++);
            const x1 = gutter + s * cw, x2 = gutter + e * cw
            signals += `<path class="vx-wave-bus" d="M${x1} ${mid}L${x1 + 4} ${hi}H${x2 - 4}L${x2} ${mid}L${x2 - 4} ${lo}H${x1 + 4}Z"/>`
              + `<text x="${x1 + cw / 2}" y="${mid + 4}" text-anchor="middle">${esc(plain(lane.vals[s]))}</text>`
          }
        }
      })
      // The mask dims everything after the current row without knowing the colour behind it.
      this.querySelector('.vx-trace-wave').innerHTML = `<svg class="vx-wave" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Waveform of the same values">`
        + `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/><rect class="vx-wave-future" y="0" height="${H}" width="0" fill="#000" fill-opacity=".7"/></mask>`
        + `<rect class="vx-wave-now" y="0" height="${H}" width="${cw}" visibility="hidden"/><rect class="vx-wave-hot" y="0" height="${H}" width="${cw}" visibility="hidden"/><path class="vx-wave-grid" d="${grid}"/>${names}`
        + `<g mask="url(#${id})">${labels}${signals}</g><rect class="vx-wave-pick" y="1" height="${H - 2}" width="${cw}" rx="3" visibility="hidden"/></svg>`
      this._wave = { gutter, cw, W }
    }

    applyRow() {
      const row = Number(this.getAttribute('row')) || 0
      this.querySelectorAll('tbody tr').forEach((tr, i) => {
        tr.classList.toggle('is-current', row === i + 1)
        tr.classList.toggle('is-future', row > 0 && i + 1 > row)
      })
      this.mark()
      if (!this._wave || this.view === 'table') return
      const { gutter, cw, W } = this._wave
      const now = this.querySelector('.vx-wave-now'), future = this.querySelector('.vx-wave-future')
      now.setAttribute('visibility', row ? 'visible' : 'hidden')
      now.setAttribute('x', gutter + (row - 1) * cw)
      future.setAttribute('x', row ? gutter + row * cw : W)
      future.setAttribute('width', row ? Math.max(0, W - gutter - row * cw) : 0)
      if (row) this.showSlot(row)
    }

    vxStep({ step }) {
      const row = step.getAttribute('row')
      this._pick = 0
      if (row) this.setAttribute('row', row); else this.removeAttribute('row')
    }
  }

  // ---- <vx-steps for="id id">: steps through <vx-step> children and drives the named targets ----
  // The panel docks to any edge, resizes by its grip and collapses to its bar; the choice is remembered.
  const DOCKS = ['top', 'right', 'bottom', 'left']
  const narrow = matchMedia('(max-width:820px)')
  class VxSteps extends HTMLElement {
    connectedCallback() {
      if (this._built) return
      this._built = true
      this.steps = [...this.querySelectorAll(':scope > vx-step')]
      this.index = 0
      const body = document.createElement('div')
      body.className = 'vx-steps-body'
      body.append(...this.childNodes)
      const bar = document.createElement('div')
      bar.className = 'vx-steps-bar'
      bar.innerHTML = '<button type="button" data-d="-1" aria-label="Previous step">←</button>'
        + '<span class="vx-count" aria-live="polite"></span>'
        + '<button type="button" data-d="1" aria-label="Next step">→</button>'
        + '<span class="vx-steps-title"></span><span class="vx-steps-hint">← → keys step</span>'
        + '<button type="button" class="vx-steps-toggle" aria-expanded="true"></button>'
        + `<span class="vx-dock" role="group" aria-label="Panel position">${DOCKS.map(d => `<button type="button" data-dock="${d}" aria-label="Dock ${d}" title="Dock ${d}"><i></i></button>`).join('')}</span>`
        + '<button type="button" class="vx-steps-fold"><i></i></button>'
      const grip = document.createElement('div')
      grip.className = 'vx-steps-grip'
      grip.tabIndex = 0
      grip.setAttribute('role', 'separator')
      grip.setAttribute('aria-label', 'Resize panel')
      grip.title = 'Drag to resize; double-click to reset'
      this.append(bar, body, grip)
      this.bar = bar

      // Compact: only the current trace row shows, so the pinned panel stays short on small screens.
      const toggle = bar.querySelector('.vx-steps-toggle')
      const setCompact = on => {
        this.classList.toggle('is-compact', on)
        toggle.setAttribute('aria-expanded', String(!on))
        toggle.textContent = on ? 'Show all' : 'Show less'
      }
      setCompact(narrow.matches)

      this.prefs = { dock: DOCKS.includes(this.getAttribute('dock')) ? this.getAttribute('dock') : 'top', collapsed: false, ...store.get('vx-steps') }
      const save = () => { store.set('vx-steps', this.prefs); this.layout() }
      bar.addEventListener('click', e => {
        const b = e.target.closest('button')
        if (!b) return
        if (b === toggle) setCompact(!this.classList.contains('is-compact'))
        else if (b.dataset.dock) { this.prefs.dock = b.dataset.dock; save() }
        else if (b.classList.contains('vx-steps-fold')) { this.prefs.collapsed = !this.prefs.collapsed; save() }
        else this.go(this.index + Number(b.dataset.d))
      })

      // Resizing: the grip sits on the panel's inner edge; its distance from the docked edge is the size.
      const measure = e => {
        const r = this.getBoundingClientRect()
        return { top: e.clientY - r.top, bottom: r.bottom - e.clientY, left: e.clientX - r.left, right: r.right - e.clientX }[this.dataset.dock]
      }
      const resize = size => {
        const side = this.side
        const max = side ? innerWidth * .6 : innerHeight * .85
        this.prefs[side ? 'w' : 'h'] = Math.round(Math.max(side ? 240 : 90, Math.min(max, size)))
        this.layout()
      }
      grip.addEventListener('pointerdown', e => {
        e.preventDefault()
        grip.setPointerCapture(e.pointerId)
        const move = ev => resize(measure(ev))
        const up = () => { grip.removeEventListener('pointermove', move); store.set('vx-steps', this.prefs) }
        grip.addEventListener('pointermove', move)
        grip.addEventListener('pointerup', up, { once: true })
        grip.addEventListener('pointercancel', up, { once: true })
      })
      grip.addEventListener('dblclick', () => { delete this.prefs[this.side ? 'w' : 'h']; save() })
      grip.addEventListener('keydown', e => {
        const grow = { top: 'ArrowDown', bottom: 'ArrowUp', left: 'ArrowRight', right: 'ArrowLeft' }[this.dataset.dock]
        const shrink = { top: 'ArrowUp', bottom: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[this.dataset.dock]
        if (e.key !== grow && e.key !== shrink) return
        e.preventDefault()
        const r = this.getBoundingClientRect()
        resize((this.side ? r.width : r.height) + (e.key === grow ? 24 : -24))
        store.set('vx-steps', this.prefs)
      })

      this._key = e => {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
        if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable],.vx-steps-grip')) return
        if (e.key === 'ArrowRight') { e.preventDefault(); this.go(this.index + 1) }
        if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(this.index - 1) }
      }
      document.addEventListener('keydown', this._key)
      this._layout = () => this.layout()
      narrow.addEventListener('change', this._layout)
      // A fixed panel is out of the flow, so the page reserves room for it: its live size goes to CSS.
      this._observer = new ResizeObserver(() => this.reserve())
      this._observer.observe(this)
      this.layout()

      // Deep link: #step=4 opens on that step, and stepping keeps the address current.
      const fromHash = () => { const m = /(?:^#|&)step=(\d+)/.exec(location.hash); return m ? Number(m[1]) - 1 : null }
      this._hash = () => { const i = fromHash(); if (i !== null && i !== this.index) this.go(i, false, true) }
      addEventListener('hashchange', this._hash)
      const start = fromHash()
      this.go(start || 0, !start, true)
    }

    disconnectedCallback() {
      document.removeEventListener('keydown', this._key)
      narrow.removeEventListener('change', this._layout)
      removeEventListener('hashchange', this._hash)
      this._observer.disconnect()
      delete root.dataset.vxDock
    }

    get side() { return this.dataset.dock === 'left' || this.dataset.dock === 'right' }

    layout() {
      const { prefs } = this
      // Side docks need width; a narrow screen falls back to the top.
      const dock = narrow.matches && (prefs.dock === 'left' || prefs.dock === 'right') ? 'top' : DOCKS.includes(prefs.dock) ? prefs.dock : 'top'
      this.dataset.dock = dock
      root.dataset.vxDock = dock
      const size = prefs[this.side ? 'w' : 'h']
      if (size) this.style.setProperty('--vx-size', size + 'px'); else this.style.removeProperty('--vx-size')
      this.classList.toggle('is-collapsed', !!prefs.collapsed)
      for (const b of this.bar.querySelectorAll('[data-dock]')) b.setAttribute('aria-pressed', String(b.dataset.dock === dock))
      const fold = this.bar.querySelector('.vx-steps-fold')
      fold.setAttribute('aria-expanded', String(!prefs.collapsed))
      fold.setAttribute('aria-label', prefs.collapsed ? 'Expand panel' : 'Collapse panel')
      fold.title = prefs.collapsed ? 'Expand panel' : 'Collapse panel'
      this.querySelector('.vx-steps-grip').setAttribute('aria-orientation', this.side ? 'vertical' : 'horizontal')
      this.reserve()
    }

    reserve() {
      const r = this.getBoundingClientRect()
      root.style.setProperty('--vx-dock-px', Math.ceil(this.side ? r.width : r.height) + 'px')
    }

    // How much of the viewport the panel covers at the top and bottom, for scrolling a focus into view.
    insets() {
      const r = this.getBoundingClientRect(), dock = this.dataset.dock
      return {
        top: dock === 'top' && getComputedStyle(this).position === 'sticky' ? Math.max(0, r.bottom) : 0,
        bottom: dock === 'bottom' ? Math.max(0, innerHeight - r.top) : 0,
      }
    }

    go(i, initial = false, silent = false) {
      if (!this.steps.length) return
      this.index = Math.max(0, Math.min(this.steps.length - 1, i))
      const step = this.steps[this.index]
      this.steps.forEach(s => { s.hidden = s !== step })
      this.bar.querySelector('.vx-count').textContent = `${this.index + 1} / ${this.steps.length}`
      this.bar.querySelector('.vx-steps-title').textContent = step.getAttribute('title') || ''
      this.bar.querySelector('[data-d="-1"]').disabled = this.index === 0
      this.bar.querySelector('[data-d="1"]').disabled = this.index === this.steps.length - 1
      // replaceState, not location.hash: stepping should not fill the back-button history.
      if (!silent) try { history.replaceState(null, '', this.index ? `#step=${this.index + 1}` : location.pathname + location.search) } catch { /* sandboxed frame */ }
      const detail = { index: this.index + 1, step, initial }
      for (const id of (this.getAttribute('for') || '').split(/\s+/).filter(Boolean)) {
        const target = document.getElementById(id)
        if (target && target.vxStep) target.vxStep(detail)
      }
      // Page-specific visuals can listen for this instead of implementing vxStep.
      this.dispatchEvent(new CustomEvent('vx-step', { bubbles: true, detail }))
    }
  }

  customElements.define('vx-code', VxCode)
  customElements.define('vx-trace', VxTrace)
  customElements.define('vx-steps', VxSteps)

  // ---- theme: follows the system until the reader picks one ----
  // The menu is read from the page's own CSS: every :root[data-theme="…"] block that carries a --vx-theme-name.
  // A stored choice this page has no block for (made on a newer page) is left stored and shown as Auto.
  {
    const names = new Map([['auto', 'Auto']])
    for (const sheet of document.styleSheets) {
      let rules = []
      try { rules = sheet.cssRules } catch { /* a stylesheet from another origin */ }
      for (const rule of rules) {
        const m = /^:root\[data-theme=["']?([\w-]+)["']?\]$/.exec(rule.selectorText || '')
        const name = m && rule.style.getPropertyValue('--vx-theme-name').trim().replace(/^["']|["']$/g, '')
        if (name) names.set(m[1], name)
      }
    }
    const stored = store.get('vx-theme')
    const select = document.createElement('select')
    select.className = 'vx-theme'
    select.setAttribute('aria-label', 'Theme')
    for (const [id, name] of names) select.add(new Option(id === 'auto' ? 'Theme: Auto' : name, id))
    const apply = theme => {
      if (theme === 'auto') delete root.dataset.theme; else root.dataset.theme = theme
      select.value = theme
    }
    select.addEventListener('change', () => { store.set('vx-theme', select.value); apply(select.value) })
    apply(names.has(stored) ? stored : names.has(root.dataset.theme) ? root.dataset.theme : 'auto')
    const host = document.querySelector('.vx-header') || document.querySelector('.vx-page')
    if (host) host.prepend(select)
  }

  // ---- symbol linking: point at a name to mark it everywhere - listings, notes, steps, traces ----
  {
    const counts = new Map()
    const bump = name => counts.set(name, (counts.get(name) || 0) + 1)
    for (const el of document.querySelectorAll('.vx-id')) bump(el.dataset.s)
    const inCode = new Set(counts.keys())
    // `code` spans in notes, steps and prose: link the names that also occur in a listing.
    for (const code of document.querySelectorAll('code')) {
      if (code.children.length || code.closest('.vx-codecell,pre')) continue
      const text = code.textContent
      let html = '', last = 0, any = false
      for (const m of text.matchAll(IDENT)) {
        if (!inCode.has(m[0])) continue
        html += esc(text.slice(last, m.index)) + ident(m[0], '')
        last = m.index + m[0].length
        any = true
        bump(m[0])
      }
      if (any) code.innerHTML = html + esc(text.slice(last))
    }
    // A trace column headed by a known name: the heading links, and its cells light up with it.
    for (const trace of document.querySelectorAll('vx-trace')) {
      trace.querySelectorAll('th').forEach((th, j) => {
        const name = th.textContent.trim()
        if (!inCode.has(name)) return
        if (!th.querySelector('.vx-id')) { th.innerHTML = ident(name, ''); bump(name) }
        trace._syms[j] = name
        for (const tr of trace.querySelectorAll('tbody tr')) if (tr.children[j]) tr.children[j].dataset.s = name
      })
      if (trace._wave) { trace.drawWave(); trace.applyRow() }
    }
    // A name seen once has nothing to link to.
    for (const el of document.querySelectorAll('.vx-id')) {
      if (counts.get(el.dataset.s) < 2) { el.classList.remove('vx-id'); el.removeAttribute('data-s') }
    }

    let hover = null, pinned = null, shown = null
    const show = () => {
      const name = hover || pinned
      if (name === shown) return
      shown = name
      for (const el of document.querySelectorAll('.is-linked')) el.classList.remove('is-linked')
      if (name) for (const el of document.querySelectorAll(`[data-s="${CSS.escape(name)}"]`)) el.classList.add('is-linked')
    }
    const symbolAt = e => { const el = e.target.closest && e.target.closest('.vx-id,.vx-wave-name[data-s]'); return el ? el.dataset.s : null }
    // While scrolling, only remember what is under the pointer; mark it once the page is still.
    // Touch has no hover: a finger landing on a name to scroll would link it and leave it linked. Taps pin instead.
    document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; hover = symbolAt(e); if (!scrolling) show() })
    scrollEnd.add(show)
    // Click pins a name (so it works by touch and survives stepping); click elsewhere or Escape releases it.
    document.addEventListener('click', e => {
      const name = symbolAt(e)
      if (name) pinned = pinned === name ? null : name
      else if (!e.target.closest('button,a,.vx-steps-grip')) pinned = null
      shown = undefined
      show()
    })
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { pinned = null; show() } })
    document.addEventListener('vx-step', () => { shown = undefined; requestAnimationFrame(show) })
  }
})()
