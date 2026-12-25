// Default auto profile, WeKnora 4818e29. Positions count Unicode code points.
export type Chunk = {
  text: string
  start: number
  end: number
  header: string
  snippet?: string
  source?: number
}
type Unit = Omit<Chunk, 'header'>
const size = 512,
  overlap = 80,
  limit = 7500
const len = (s: string) => Array.from(s).length
function spans(text: string) {
  const patterns = [
    /\$\$[^]*?\$\$/gu,
    /!?\[[^\]\n]{1,200}\]\([^\n)]{1,500}\)/gu,
    /!\[\]\([^\n)]{1,500}\)/gu,
    /(?<! ) *\|[^\n]*\|[\r\n]+\s*(?:\|\s*:?-{3,}:?\s*)+\|[\r\n]+/gu,
    /(?<! ) *\|[^\n]*\|[\r\n]+/gu,
    /\x60{3}\w*[\r\n][^]*?\x60{3}/gu,
    /\x60[^\x60\r\n]+\x60/gu,
  ]
  const all = patterns
    .flatMap((p) => Array.from(text.matchAll(p), (m) => ({ at: m.index, text: m[0] })))
    .sort((a, b) => a.at - b.at || b.text.length - a.text.length)
  let offset = 0,
    pos = 0
  const out: Unit[] = []
  for (const m of all)
    if (m.at >= offset) {
      const start = pos + len(text.slice(offset, m.at))
      pos = start + len(m.text)
      out.push({ text: m.text, start, end: pos })
      offset = m.at + m.text.length
    }
  return out
}
function pieces(text: string, depth = 0): string[] {
  const sep = [/(\n\n)/, /(\n)/, /(。)/][depth]
  if (!sep || len(text) <= size) return [text]
  return text
    .split(sep)
    .filter(Boolean)
    .flatMap((x) => pieces(x, depth + 1))
}
function cut(text: string, start: number) {
  const chars = Array.from(text),
    out: Unit[] = []
  for (let i = 0; i < chars.length; ) {
    let end = i + limit
    if (end <= chars.length) {
      for (let j = end - 1; j > i && j > end - 200; j--)
        if (chars[j] === '\n' || chars[j] === ' ') {
          end = j + 1
          break
        }
    } else end = chars.length
    out.push({ text: chars.slice(i, end).join(''), start: start + i, end: start + end })
    i = end
  }
  return out
}
function tail(units: Unit[], max: number) {
  if (max <= 0) return []
  const last = units.at(-1)!.end
  const text = units
    .filter((u) => u.end > u.start)
    .map((u) => u.text)
    .join('')
  const chars = Array.from(text).slice(-max - 4)
  const window = chars.join('')
  const protectedRanges = spans(window)
  let priority = 4,
    cutAt = -1
  for (const m of window.matchAll(/\r\n\r\n|\n\n|\r?\n(?!\n)|[。？！]|[.!?] /g)) {
    const p = m[0].endsWith('\n') ? (m[0].split('\n').length > 2 ? 1 : 2) : 3
    if (p >= priority) continue
    const i = len(window.slice(0, m.index)),
      end = i + m[0].length
    if (
      end < chars.length - max ||
      !chars.slice(end).join('').trim() ||
      protectedRanges.some((x) => x.start <= i && i < x.end)
    )
      continue
    priority = p
    cutAt = end
  }
  if (cutAt < 0) return []
  const start = last - chars.length + cutAt
  return units
    .filter((u) => u.end > start)
    .map((u) =>
      u.start >= start
        ? u
        : {
            ...u,
            start,
            text: Array.from(u.text)
              .slice(start - u.start)
              .join(''),
          },
    )
}
function columns(text: string) {
  const line = text
    .split('\n')
    .map((x) => x.trim())
    .find((x) => x.startsWith('|') && x.endsWith('|'))
  return line ? (line.replace(/\\./g, 'x').match(/\|/g)?.length ?? 1) - 1 : 0
}
function legacy(text: string, base = 0) {
  const chars = Array.from(text),
    units: Unit[] = [],
    out: Chunk[] = []
  let pos = 0
  function plain(end: number) {
    if (pos === end) return
    for (const part of pieces(chars.slice(pos, end).join(''))) {
      const start = pos
      pos += len(part)
      units.push({ text: part, start, end: pos })
    }
  }
  for (const s of spans(text)) {
    plain(s.start)
    if (s.end - s.start > limit) units.push(...cut(s.text, s.start))
    else units.push(s)
    pos = s.end
  }
  plain(chars.length)
  let group: Unit[] = [],
    count = 0,
    header = '',
    pending = false,
    extend = false
  function flush() {
    if (group.length)
      out.push({
        text: group.map((u) => u.text).join(''),
        start: base + group[0].start,
        end: base + group.at(-1)!.end,
        header: '',
      })
    group = []
    count = 0
  }
  for (const u of units) {
    const n = u.end - u.start
    if (n > limit) {
      flush()
      header = ''
      for (const c of cut(u.text, base + u.start)) out.push({ ...c, header: '' })
      continue
    }
    const cols = columns(u.text)
    const mismatch = !!(
      header &&
      cols &&
      columns(header) !== cols &&
      !extend &&
      !/\n\r?\n[ \t\r]*$/.test(u.text)
    )
    if (header && (pending || mismatch || !u.text.trimStart().startsWith('|'))) {
      if (cols && (pending || mismatch)) flush()
      header = ''
      extend = false
    } else if (extend) {
      if (cols) header = u.text + header.split('\n').find((l) => l.includes('---')) + '\n'
      extend = false
    } else if (!header && /^\s*\|[^\n]*\r?\n\s*(?:\|\s*:?-{3,}:?\s*)+\|?[\r\n]+$/.test(u.text)) {
      header = u.text
      extend = /^[ | \t]+$/.test(header.split('\n')[0].trim())
    }
    pending = !!header && !extend && /\n\r?\n[ \t\r]*$/.test(u.text)
    const h = len(header) <= size ? len(header) : 0
    if (group.length && count + n + h > size) {
      const keep = tail(group, Math.min(overlap, size - n))
      flush()
      group = keep
      count = keep.reduce((s, v) => s + v.end - v.start, 0)
      if (h && h + n <= size) {
        while (group.length && count + n + h > size) {
          const v = group.shift()!
          count -= v.end - v.start
        }
        const col = header
          .split('\n')
          .map((x) => x.trim())
          .find((x) => x && !x.includes('---') && /[^| \t]/.test(x))
        const already = [group.map((x) => x.text).join(''), u.text].some(
          (t) => t.includes(header) || (col && t.includes(col)),
        )
        if (!already && (!cols || columns(header) === cols)) {
          const start = group[0]?.start ?? u.start
          group.unshift({ text: header, start, end: start })
          count += h
        }
      }
    }
    group.push(u)
    count += n
  }
  flush()
  return out
}

type Heading = { start: number; level: number; header: string }
function headings(text: string, marks: Heading[], level: number) {
  const chars = Array.from(text),
    out: Chunk[] = []
  const bounds = marks.filter((m) => m.level <= level)
  if (bounds[0]?.start !== 0) bounds.unshift({ start: 0, level: 0, header: '' })
  if (bounds.length <= 1) return legacy(text)
  let j = 0
  for (const [i, b] of bounds.entries()) {
    const end = bounds[i + 1]?.start ?? chars.length
    const section = chars.slice(b.start, end).join('')
    if (len(b.header) + 2 + end - b.start <= size) {
      out.push({ text: section, start: b.start, end, header: b.header })
      continue
    }
    for (const c of legacy(section, b.start)) {
      while (j < marks.length && marks[j].start <= c.start) j++
      c.header = marks[j - 1]?.header ?? b.header
      out.push(c)
    }
  }
  const result: Chunk[] = []
  for (const c of out) {
    const prev = result.at(-1)
    if (prev && prev.end === c.start && len(prev.text) < 256 && len(prev.text) + len(c.text) <= size) {
      const a = prev.header.split('\n'),
        b = c.header.split('\n')
      let n = 0
      while (n < a.length && a[n] === b[n]) n++
      const prefix = a.slice(0, n).join('\n')
      if (prefix) {
        prev.header = prefix
        prev.text += c.text
        prev.end = c.end
        continue
      }
    }
    result.push(c)
  }
  return result
}
function heuristic(text: string, points: Set<number>) {
  const chars = Array.from(text),
    out: Chunk[] = []
  if (chars.length <= size) return legacy(text)
  let p = 0
  for (const [i, r] of chars.entries()) {
    if (r === '\f') points.add(i)
    if (r === '\n') {
      if (++p >= 3 && chars[i + 1] !== '\n') points.add(i + 1)
    } else p = 0
  }
  const protectedRanges = spans(text)
  let j = 0
  const bounds = Array.from(points)
    .sort((a, b) => a - b)
    .filter((i) => {
      while (j < protectedRanges.length && protectedRanges[j].end <= i) j++
      return j === protectedRanges.length || protectedRanges[j].start >= i
    })
  if (!bounds.length) return legacy(text)
  if (bounds[0]) bounds.unshift(0)
  bounds.push(chars.length)
  let start = 0,
    end = 0
  function emit() {
    const raw = chars.slice(start, end).join('')
    if (raw.trim()) out.push({ text: raw, start, end, header: '' })
  }
  for (let i = 1; i < bounds.length; i++) {
    const next = bounds[i]
    if (next - end > size) {
      emit()
      for (const c of legacy(chars.slice(end, next).join(''), end)) out.push(c)
      start = next
    } else if (next - start > size && end - start >= 128) {
      emit()
      const prev = bounds[i - 2],
        low = Math.max(0, end - 160)
      if (prev >= low) start = prev
      else {
        start = Math.max(0, end - overlap)
        for (let k = start; k > low; k--)
          if (chars[k] === '\n') {
            start = k + 1
            break
          }
      }
    }
    end = next
  }
  emit()
  return out
}
function valid(parts: Chunk[], total: number) {
  if (!parts.length || (parts.length === 1 && total > 1024)) return false
  let tiny = 0,
    max = 0
  for (const [i, c] of parts.entries()) {
    const n = len(c.text)
    if (n < 50 && i < parts.length - 1) tiny++
    max = Math.max(max, n)
  }
  return !((tiny > 2 && tiny > Math.floor(parts.length / 4)) || (max < 128 && total > 512) || max > 1024)
}
export function split(text: string) {
  const lines = text.split('\n'),
    marks: Heading[] = [],
    levels = [0, 0, 0, 0, 0, 0, 0],
    stack: string[] = [],
    points = new Set<number>()
  let fence = '',
    inside = false,
    offset = 0,
    markers = 0,
    chapter = false
  for (const line of lines) {
    const start = offset
    offset += len(line) + 1
    const f = /^ {0,3}(\x60{3,}|~{3,})(.*)$/u.exec(line.replace(/\r$/, ''))
    const code = !!fence || (!!f && !(f[1][0] === '\x60' && f[2].includes('\x60')))
    if (f && code) {
      if (!fence) fence = f[1]
      else if (f[1].startsWith(fence) && !f[2].trim()) fence = ''
    }
    const heading = !code && /^(#{1,6})\s+(.+?)(?:[ \t]+#+)?\s*$/u.exec(line)
    if (heading) {
      const level = heading[1].length
      levels[level]++
      stack.length = level
      stack[level - 1] = heading[2].trim() ? heading[1] + ' ' + heading[2].trim() : ''
      marks.push({ start, level, header: stack.filter(Boolean).join('\n') })
    }
    const title =
      /^[ \t]*(?:(?:Kapitel|Abschnitt|Teil|Chapter|Section|Part)\s+(?:[0-9]+|[IVX]{1,5})[.: ]|第[ \t]*[一二三四五六七八九十百千零〇0-9]+[ \t]*(?:章|节|節|部分|篇)[ \t]?)[^\n]{0,200}$/u.test(
        line,
      )
    const numbered = /^[ \t]*(?:\d+(?:\.\d+){1,3}\.?|(?:\d+|[IVX]{1,5})\.)[ \t]+\S[^\n]{0,200}$/u.test(
      line,
    )
    const caps = /^[ \t]*[A-ZÄÖÜ][A-ZÄÖÜ -]{3,80}:?\s*$/.test(line)
    const rule = /^[ \t]*(?:-{3,}|={3,}|\*{3,}|_{3,})[ \t]*$/.test(line)
    if (!code && !heading) {
      chapter ||= title
      markers += Number(numbered) + Number(caps) + Number(rule)
    }
    if (line.trim().startsWith('\x60\x60\x60')) inside = !inside
    else if (
      !inside &&
      (title ||
        numbered ||
        caps ||
        rule ||
        /^[ \t]*(?:Seite|Page|页码?)\s+\d+(?:\s*(?:von|of|\/)\s*\d+)?[ \t]*$/i.test(line))
    )
      points.add(start)
  }
  const total = offset - 1
  if (marks.length >= 3 && marks.length / lines.length > 0.005) {
    const level = levels.findIndex((x) => x >= 3)
    const passages = headings(text, marks, level < 0 ? levels.findLastIndex((x) => x > 0) : level)
    if (valid(passages, total)) return { strategy: 'heading', passages }
  }
  if (chapter || markers >= 5 || text.includes('\f')) {
    const passages = heuristic(text, points)
    if (valid(passages, total)) return { strategy: 'heuristic', passages }
  }
  return { strategy: 'legacy', passages: legacy(text) }
}
