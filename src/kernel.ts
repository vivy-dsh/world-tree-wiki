// TypeScript port of the pinned WeKnora text routines. See THIRD_PARTY.md.
import { split } from './split.ts'

type Identity = { id: string; names: string[] }
type Inputs = { source?: string; target?: Identity; candidates?: Identity[] }
function surface({ id, names }: Identity) {
  return {
    slug: new Set(
      id
        .slice(id.indexOf('/') + 1)
        .toLowerCase()
        .split(/[-_.\s]+/u)
        .filter(Boolean),
    ),
    grams: names.map((name) => {
      const letters = Array.from(name.toLowerCase().replace(/[^\p{L}\p{Nd}]/gu, ''))
      return new Set(letters.length < 2 ? letters : letters.slice(1).map((r, i) => letters[i] + r))
    }),
  }
}
function similarity(a: Set<string>, b: Set<string>) {
  let n = 0
  for (const x of a) if (b.has(x)) n++
  return n / (a.size + b.size - n || 1)
}
function matches({ target, candidates = [] }: Inputs) {
  if (!target) return {}
  const a = surface(target)
  const hits = new Map<string, number>()
  for (const p of candidates) {
    const b = surface(p)
    let score = similarity(a.slug, b.slug)
    for (const x of a.grams) for (const y of b.grams) score = Math.max(score, similarity(x, y))
    if (score >= 0.6) hits.set(p.id, score)
  }
  return Object.fromEntries(hits)
}
function quality(body: string, source: string) {
  const seen = new Map<string, number>(),
    sentences = new Map<string, number>()
  function bump(map: Map<string, number>, key: string) {
    const n = (map.get(key) ?? 0) + 1
    map.set(key, n)
    return n
  }
  let short = 0,
    long = 0,
    repeat = 0,
    fence = false
  for (const raw of body.split('\n')) {
    const line = raw.trim()
    if (/^(?:```|~~~)/.test(line)) {
      fence = !fence
      continue
    }
    if (!line || fence || /^[|#]/.test(line)) continue
    const chars = Array.from(line)
    if (chars.length >= 1024) {
      const blocks = new Map<string, number>()
      let dup = 0
      for (let i = 0; i + 64 <= chars.length; i += 64)
        if (bump(blocks, chars.slice(i, i + 64).join('')) > 2) dup += 64
      if (dup >= 512 && dup * 2 > chars.length) return true
    }
    for (const s of line.split(/[。！？]/)) {
      const sentence = s.trim(),
        n = Array.from(sentence).length
      if (n >= 40 && bump(sentences, sentence) > 2) repeat += n
    }
    const key = line.replace(/\s+/gu, ' '),
      n = Array.from(key).length
    if (n >= 40) {
      if (bump(seen, key) > 1) long += n
    } else if (n >= 8 && bump(seen, key) > 8) short += n
  }
  const total = Array.from(body).length
  return (
    (short >= 200 && short * 5 >= total) ||
    (long >= 200 && long * 20 >= total) ||
    (repeat >= 200 && repeat * 10 >= total) ||
    (total > 16000 && total > 4 * Array.from(source).length)
  )
}
function snippet(text: string, re: RegExp) {
  const m = re.exec(text)
  if (!m) return {}
  const left = Array.from(text.slice(0, m.index)).slice(-60)
  const hit = Array.from(m[0])
  const right = Array.from(text.slice(m.index + m[0].length)).slice(0, 60)
  const value = [...left, ...hit.slice(0, 100), hit.length > 100 ? '...' : '', ...right]
    .join('')
    .replace(/[ \n]+/g, ' ')
    .trim()
  return { snippet: '... ' + value + ' ...' }
}
function analyze(body: string, query: string, options: Inputs) {
  const { strategy, passages } = split(body)
  const re = query
    ? new RegExp(Array.from(query, (c) => '\\u{' + c.codePointAt(0)!.toString(16) + '}').join(''), 'iu')
    : null
  return {
    strategy,
    matches: matches(options),
    passages: re ? passages.map((p) => ({ ...p, ...snippet(p.text, re) })) : passages,
  }
}
export function passages(
  body: string,
  query: string,
  check: true,
  options?: Inputs,
): Promise<{ repeated: boolean }>
export function passages(
  body: string,
  query: string,
  check?: false,
  options?: Inputs,
): Promise<ReturnType<typeof analyze>>
export async function passages(body: string, query: string, check = false, options: Inputs = {}) {
  return check ? { repeated: quality(body, options.source || body) } : analyze(body, query, options)
}
