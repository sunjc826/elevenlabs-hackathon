// Named syntax tokens. A page's listings say what each piece of code *is* (a kind from this table);
// a theme in kit/themes.css says what colour each kind has (--tk-<kind>). So a page never holds a
// theme's colours, and a new theme is one more block of CSS with no listing highlighted again.
//
// Each kind lists the TextMate scopes it stands for. The first scope is the representative one:
// scripts/theme.mjs asks a VS Code theme for that scope's colour when it writes a theme block.
// Adding a kind means adding its --tk- colour to every theme and its class to kit.css.
export const KINDS = {
  comment: ['comment'],
  string: ['string', 'meta.preprocessor.string'],
  regexp: ['string.regexp'],
  escape: ['constant.character.escape'],
  number: ['constant.numeric', 'keyword.other.unit', 'meta.preprocessor.numeric'],
  constant: ['constant.language'],
  'constant-other': ['constant.other', 'constant'],
  option: ['constant.other.option'],
  keyword: ['keyword', 'keyword.operator.new', 'keyword.operator.expression', 'keyword.operator.wordlike', 'keyword.operator.sizeof', 'keyword.operator.instanceof', 'keyword.operator.logical.python'],
  control: ['keyword.control'],
  operator: ['keyword.operator.arithmetic', 'keyword.operator'],
  storage: ['storage.modifier', 'storage'],
  'storage-type': ['storage.type'],
  function: ['entity.name.function'],
  'support-function': ['support.function'],
  type: ['entity.name.type', 'entity.name.class', 'entity.name.namespace', 'entity.other.inherited-class'],
  'support-type': ['support.type', 'support.class'],
  'support-constant': ['support.constant'],
  variable: ['variable.other', 'variable', 'support.variable', 'entity.name.variable', 'meta.definition.variable.name'],
  parameter: ['variable.parameter'],
  property: ['variable.other.property', 'variable.other.member', 'variable.other.object.property', 'support.type.property-name', 'meta.object-literal.key'],
  'variable-constant': ['variable.other.constant', 'variable.other.enummember'],
  'variable-language': ['variable.language'],
  tag: ['entity.name.tag'],
  attribute: ['entity.other.attribute-name'],
  preprocessor: ['meta.preprocessor'],
  inserted: ['markup.inserted'],
  deleted: ['markup.deleted'],
  heading: ['markup.heading'],
}

const within = (scope, prefix) => scope === prefix || scope.startsWith(prefix + '.')
const RULES = Object.entries(KINDS).flatMap(([kind, scopes]) => scopes.map(scope => ({ kind, scope })))

// The kind of a token from its scope stack (outermost first), or null for plain text. As in a
// TextMate theme, the innermost scope that any rule covers decides, by its longest matching rule.
export function kindOf(scopes) {
  for (let i = scopes.length - 1; i >= 0; i--) {
    let best = null
    for (const rule of RULES) if (within(scopes[i], rule.scope) && (!best || rule.scope.length > best.scope.length)) best = rule
    if (best) return best.kind
  }
  return null
}

// What a VS Code theme (as Shiki loads it) gives one scope: { color, fontStyle }, either possibly
// undefined. Only single-scope selectors are considered; the longest match wins, then the later rule.
export function styleOf(theme, scope) {
  const found = { color: [0, undefined], fontStyle: [0, undefined] }
  for (const { scope: selectors, settings } of theme.settings || []) {
    if (!selectors || !settings) continue
    for (const selector of [selectors].flat().flatMap(s => s.split(',')).map(s => s.trim())) {
      if (!selector || selector.includes(' ') || !within(scope, selector)) continue
      if (settings.foreground && selector.length >= found.color[0]) found.color = [selector.length, settings.foreground.toLowerCase().replace(/^(#[0-9a-f]{6})ff$/, '$1')]
      if (settings.fontStyle !== undefined && selector.length >= found.fontStyle[0]) found.fontStyle = [selector.length, settings.fontStyle]
    }
  }
  return { color: found.color[1], fontStyle: found.fontStyle[1] }
}
