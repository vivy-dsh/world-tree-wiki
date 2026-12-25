import { posix } from 'node:path'
import MarkdownIt from 'markdown-it'
import { parseDocument } from 'yaml'

// Parse only. HTML blocks and comments stay opaque and are never rendered here.
const markdown = new MarkdownIt({ html: true })
markdown.inline.ruler.before('image', 'wikilink', (state, silent) => {
  const start = state.pos
  if (state.src[start] !== '[' && state.src[start] !== '!') return false
  const match = /^!?\[\[([^\[\]\n|]+)(?:\|([^\[\]\n]*))?\]\]/.exec(state.src.slice(start, state.posMax))
  if (!match) return false
  if (!silent) {
    const token = state.push('wikilink', '', 0)
    token.meta = {target:match[1].trim()}
    token.content = match[2]?.trim() || match[1].trim()
  }
  state.pos += match[0].length
  return true
})

function metadata(lines) {
  if (!/^---[ \t]*$/.test(lines[0])) return { attributes: {}, first: 0 }
  const end = lines.findIndex((line, i) => i > 0 && /^(?:---|\.\.\.)[ \t]*$/.test(line))
  if (end < 0) throw new Error()
  const doc = parseDocument(lines.slice(1, end).join('\n'), {
    schema: 'failsafe', resolveKnownTags: false, logLevel: 'silent', prettyErrors: false,
  })
  if (doc.errors.length || doc.warnings.length) throw new Error()
  const attributes = doc.toJS({ maxAliasCount: 0 }) ?? {}
  if (Array.isArray(attributes) || typeof attributes !== 'object') throw new Error()
  return { attributes, first: end + 1 }
}

function strings(value) {
  const values = Array.isArray(value) ? value : [value]
  return [...new Set(values.filter(v => typeof v === 'string').map(v => v.trim()).filter(Boolean))]
}

function label(children) {
  return children.map(t => t.type === 'softbreak' ? ' ' : t.content).join('').trim()
}

function inlineLinks(token, source) {
  const links = []
  let href, begin
  for (const [i, child] of token.children.entries()) {
    let target, text
    if (child.type === 'link_open') {
      href = child.attrGet('href')
      begin = i + 1
    } else if (child.type === 'link_close') {
      target = href
      text = label(token.children.slice(begin, i))
    } else if (child.type === 'wikilink' && !href) {
      target = child.meta.target
      text = child.content
    } else if (child.type === 'image') {
      target = child.attrGet('src')
      text = child.content
    }
    if (child.type === 'link_close') href = undefined
    if (!target || /^[a-z][\w+.-]*:|^[/\\]/i.test(target)) continue
    links.push({ target, label: text || target, wiki: child.type === 'wikilink', source })
  }
  return links
}

// Each section ends before the next heading at *any* level. The offsets are
// absolute JS string positions in the original file, including BOM and CRLF.
function parse(path, text) {
  const bom = text.startsWith('\uFEFF') ? 1 : 0
  const lines = text.slice(bom).split(/\r\n?|\n/)
  const starts = [bom], bytes = [bom * 3]
  for (const match of text.matchAll(/\r\n?|\n/g)) {
    bytes.push(bytes.at(-1) + Buffer.byteLength(lines[starts.length - 1]) + match[0].length)
    starts.push(match.index + match[0].length)
  }
  bytes.push(bytes.at(-1) + Buffer.byteLength(lines.at(-1)))
  const offset = line => starts[line] ?? text.length
  const { attributes, first } = metadata(lines)
  const tokens = markdown.parse(text.slice(offset(first)), {})
  const id = strings(attributes.id)[0]
  const validId = typeof attributes.id === 'string' && /^[\p{L}\p{N}_][\p{L}\p{N}._-]{0,127}$/u.test(id ?? '')
  let unsafe = attributes.id != null && !validId
  let title
  const sections = [], links = [], blocks = []
  const occurrences = new Map(), stack = [], blockIds = new Set()
  const count = Math.max(first + 1, lines.length - Number(lines.at(-1) === ''))
  let section:{title:string;level?:number;anchor?:{headings:string[],occurrence:number};lines:number[];start:number;bodyStart:number} = { title: '', start: offset(first), bodyStart: offset(first), lines: [first + 1] }
  function finish(until) {
    if (!section.anchor && !text.slice(section.start, offset(until)).trim() && tokens.length) return
    sections.push({ ...section, lines: [section.lines[0], until], end: offset(until), bodyEnd: offset(until),
      startByte: bytes[section.lines[0] - 1] ?? bytes.at(-1), endByte: bytes[until] ?? bytes.at(-1) })
  }

  for (const [i, token] of tokens.entries()) {
    if (token.type === 'heading_open') {
      const [from, after] = token.map.map(n => first + n)
      finish(from)
      const name = label(tokens[i + 1].children)
      const level = Number(token.tag.slice(1))
      if (token.level || !name) unsafe = true
      if (!title && level === 1 && !token.level) title = name
      while (stack.length && stack.at(-1).level >= level) stack.pop()
      stack.push({ level, name })
      const headings = stack.map(h => h.name)
      const key = JSON.stringify(headings)
      const occurrence = (occurrences.get(key) ?? 0) + 1
      occurrences.set(key, occurrence)
      section = { title: name, level, anchor: { headings, occurrence }, lines: [from + 1],
        start: offset(from), bodyStart: offset(after) }
    } else if (token.type === 'fence') {
      const bodyLines = token.content.split('\n').length - Number(token.content.endsWith('\n'))
      if (token.map[1] - token.map[0] !== bodyLines + 2) unsafe = true
    } else if (token.type === 'html_block') {
      if (/^\s*<!--/.test(token.content) && !token.content.includes('-->')) unsafe = true
    } else if (token.type === 'inline') {
      links.push(...inlineLinks(token, section.anchor))
      if (tokens[i - 1]?.type !== 'paragraph_open' || token.children.at(-1)?.type !== 'text') continue
      const block = /(?:^|\s)\^([a-zA-Z0-9-]+)\s*$/.exec(token.content)?.[1]
      if (!block) continue
      if (blockIds.has(block)) unsafe = true
      blockIds.add(block)
      // A standalone marker can name the preceding paragraph, list or code block.
      const previous = tokens[i - 2]
      let from = token.map[0]
      if (token.content.trim() === '^' + block && previous) {
        for (let j = i - 2; j >= 0; j--) {
          const opener = tokens[j]
          if (opener.level !== previous.level || !opener.map) continue
          if (opener.type !== 'heading_open') from = opener.map[0]
          break
        }
      }
      const start = offset(first + from), end = offset(first + token.map[1])
      blocks.push({ title: '^' + block, anchor: { block }, start, end, bodyStart: start, bodyEnd: end,
        startByte: bytes[first + from], endByte: bytes[first + token.map[1]],
        lines: [first + from + 1, first + token.map[1]] })
    }
  }
  finish(count)
  title = strings(attributes.title)[0] || title || posix.basename(path).replace(/\.md$/i, '')
  if (!sections[0].anchor) sections[0].title = title
  return { title, ...(validId && { id }), aliases: strings(attributes.aliases), tags: strings(attributes.tags),
    sections: sections.concat(blocks), links, unsafe }
}

export function parsePage(path, text) {
  try {
    return parse(path, text)
  } catch {
    // Parser diagnostics can quote user text. Keep them inside this boundary.
    throw Object.assign(new Error('invalid_markdown'), { code: 'invalid_markdown' })
  }
}
