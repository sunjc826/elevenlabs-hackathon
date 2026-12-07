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

  const source = el => {
    const holder = el.querySelector(':scope > script[type="text/plain"]')
    return (holder ? holder.textContent : el.textContent).replace(/^\s*\n/, '').replace(/\s+$/, '')
  }

  // ---- highlighting: keywords and comments only, so colour stays free for categories ----
  const cLike = 'if else for while do return switch case break continue default struct enum static const void int char long short unsigned signed float double sizeof typedef union goto extern inline volatile'
  const jsLike = 'const let var function return if else for while do class extends new this import export from default async await try catch finally throw typeof instanceof null undefined true false switch case break continue yield of in'
  const LANGS = {
    verilog: { line: ['//'], block: true, kw: 'module endmodule input output inout wire reg logic parameter localparam assign always always_ff always_comb always_latch initial begin end if else case endcase for generate endgenerate posedge negedge or function endfunction task endtask integer genvar typedef enum struct packed' },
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
    const re = new RegExp(`(${comment.join('|') || '(?!)'})|(${string.join('|')})|([A-Za-z_$][\\w$]*)`, 'g')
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
      if (piece) lines[lines.length - 1] += cls ? `<span class="${cls}">${esc(piece)}</span>` : esc(piece)
    })
    let last = 0
    for (const m of text.matchAll(re)) {
      put(text.slice(last, m.index))
      put(m[0], m[1] ? 'c' : m[3] && isKw(m[3]) ? 'k' : '')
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
      const legend = [], chunks = []
      let cur = null, m
      for (const line of source(this).split('\n')) {
        if ((m = line.match(/^§legend\s+(\S+)\s+(\S+)\s+(.*)$/))) legend.push({ key: m[1], hue: m[2], label: m[3] })
        else if (line.trim() === '§§') { if (cur) cur.cells.push([]) }
        else if ((m = line.match(/^§(?:\s+(.*))?$/))) {
          const [left, ...tag] = (m[1] || '').split('|')
          cur = { cat: '', id: '', tag: tag.join('|').trim(), cells: [[]] }
          for (const word of left.trim().split(/\s+/).filter(Boolean)) {
            if (word[0] === '#') cur.id = word.slice(1); else if (word !== '-') cur.cat = word
          }
          chunks.push(cur)
        } else if (cur) cur.cells[cur.cells.length - 1].push(line)
      }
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
            const rendered = lines.length ? highlight(lines.join('\n'), langs[Math.min(codeIndex, langs.length - 1)] || '', extra) : []
            codeIndex++
            html += `<div class="vx-cell vx-codecell">${rendered.map(l => `<span class="vx-l" data-n="${counters[i]++}">${l}</span>`).join('')}</div>`
          } else {
            const tag = !tagged && chunk.tag ? `<span class="vx-tag">${inline(chunk.tag)}</span>` : ''
            tagged = true
            html += `<div class="vx-cell vx-note">${tag}${paragraphs(lines)}</div>`
          }
        })
        html += '</div>'
      })
      this.innerHTML = html + '</div>'
      this.applyActive()
    }

    applyActive() {
      const wanted = (this.getAttribute('active') || '').trim().split(/\s+/).filter(Boolean)
      let first = null
      for (const row of this.querySelectorAll('.vx-row[data-n]')) {
        const on = wanted.includes(row.dataset.n) || (row.dataset.id && wanted.includes(row.dataset.id))
        row.classList.toggle('is-active', on)
        if (on && !first) first = row
      }
      this.classList.toggle('has-active', !!first)
      if (first && this._scroll) {
        // Keep the focused chunk clear of a pinned <vx-steps> panel; move only when needed.
        const panel = document.querySelector('vx-steps')
        const top = 12 + (panel && getComputedStyle(panel).position === 'sticky' ? Math.max(0, panel.getBoundingClientRect().bottom) : 0)
        const r = first.getBoundingClientRect()
        if (r.top < top || r.bottom > innerHeight - 12) scrollBy({ top: r.top - top, behavior: 'smooth' })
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
  class VxTrace extends HTMLElement {
    static observedAttributes = ['row']
    connectedCallback() { if (!this._built) { this._built = true; this.build() } }
    attributeChangedCallback() { if (this._built) this.applyRow() }

    build() {
      const rows = source(this).split('\n').filter(l => l.trim()).map(l => l.split('|').map(c => c.trim()))
      const [head, ...body] = rows
      const caption = this.getAttribute('caption')
      this.innerHTML = `${caption ? `<div class="vx-trace-caption">${inline(caption)}</div>` : ''}<div class="vx-trace-wrap"><table>`
        + `<thead><tr>${head.map(h => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead><tbody>`
        + body.map((r, i) => `<tr>${r.map((c, j) => `<td${i && j && body[i - 1][j] !== c ? ' class="is-changed"' : ''}>${inline(c)}</td>`).join('')}</tr>`).join('')
        + '</tbody></table></div>'
      this.applyRow()
    }

    applyRow() {
      const row = Number(this.getAttribute('row')) || 0
      this.querySelectorAll('tbody tr').forEach((tr, i) => {
        tr.classList.toggle('is-current', row === i + 1)
        tr.classList.toggle('is-future', row > 0 && i + 1 > row)
      })
    }

    vxStep({ step }) {
      const row = step.getAttribute('row')
      if (row) this.setAttribute('row', row); else this.removeAttribute('row')
    }
  }

  // ---- <vx-steps for="id id">: steps through <vx-step> children and drives the named targets ----
  class VxSteps extends HTMLElement {
    connectedCallback() {
      if (this._built) return
      this._built = true
      this.steps = [...this.querySelectorAll(':scope > vx-step')]
      this.index = 0
      const bar = document.createElement('div')
      bar.className = 'vx-steps-bar'
      bar.innerHTML = '<button type="button" data-d="-1" aria-label="Previous step">←</button>'
        + '<span class="vx-count" aria-live="polite"></span>'
        + '<button type="button" data-d="1" aria-label="Next step">→</button>'
        + '<span class="vx-steps-title"></span><span class="vx-steps-hint">← → keys step</span>'
        + '<button type="button" class="vx-steps-toggle" aria-expanded="true"></button>'
      // Compact: only the current trace row shows, so the pinned panel stays short on small screens.
      const toggle = bar.querySelector('.vx-steps-toggle')
      const setCompact = on => {
        this.classList.toggle('is-compact', on)
        toggle.setAttribute('aria-expanded', String(!on))
        toggle.textContent = on ? 'Show all' : 'Show less'
      }
      setCompact(matchMedia('(max-width:820px)').matches)
      bar.addEventListener('click', e => {
        const b = e.target.closest('button')
        if (b === toggle) setCompact(!this.classList.contains('is-compact'))
        else if (b) this.go(this.index + Number(b.dataset.d))
      })
      this.prepend(bar)
      this.bar = bar
      this._key = e => {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
        if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return
        if (e.key === 'ArrowRight') { e.preventDefault(); this.go(this.index + 1) }
        if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(this.index - 1) }
      }
      document.addEventListener('keydown', this._key)
      this.go(0, true)
    }
    disconnectedCallback() { document.removeEventListener('keydown', this._key) }

    go(i, initial = false) {
      if (!this.steps.length) return
      this.index = Math.max(0, Math.min(this.steps.length - 1, i))
      const step = this.steps[this.index]
      this.steps.forEach(s => { s.hidden = s !== step })
      this.bar.querySelector('.vx-count').textContent = `${this.index + 1} / ${this.steps.length}`
      this.bar.querySelector('.vx-steps-title').textContent = step.getAttribute('title') || ''
      this.bar.querySelector('[data-d="-1"]').disabled = this.index === 0
      this.bar.querySelector('[data-d="1"]').disabled = this.index === this.steps.length - 1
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
})()
