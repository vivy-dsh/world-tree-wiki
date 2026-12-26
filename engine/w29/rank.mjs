import { posix } from 'node:path'
const terms = (s) =>
  new Set(
    s
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .match(/[a-z][a-z0-9]{1,}/g)
      ?.filter(
        (t) =>
          ![
            'js',
            'lib',
            'true',
            'false',
            'null',
            'the',
            'and',
            'of',
            'is',
            'to',
            'in',
            'function',
            'var',
            'return',
          ].includes(t),
      ) ?? [],
  )
const common = (a, b) => [...a].filter((t) => b.has(t)).length
export function rank(files, { entry, prompt }, wiki) {
  const query = terms(prompt)
  const all = Object.keys(files).filter((f) => f.endsWith('.js'))
  const frequency = new Map()
  const tokens = new Map(all.map((f) => [f, terms(files[f])]))
  for (const set of tokens.values()) for (const t of set) frequency.set(t, (frequency.get(t) ?? 0) + 1)
  const score = (text) =>
    [...terms(text)].reduce(
      (n, t) => n + (query.has(t) ? Math.log(1 + all.length / (frequency.get(t) ?? 1)) : 0),
      0,
    )
  const adj = new Map(all.map((f) => [f, new Set()]))
  const incoming = new Map(all.map((f) => [f, new Set()]))
  const guides = []
  for (const row of wiki?.rows ?? [])
    for (const fact of row.facts) {
      const edge = /^`([^`]+)` requires `([^`]+)`/.exec(fact.quote)
      if (edge && adj.has(edge[1]) && incoming.has(edge[2])) {
        adj.get(edge[1]).add(edge[2])
        incoming.get(edge[2]).add(edge[1])
      } else if (row.name.startsWith('guide-')) guides.push(fact.quote)
    }
  const related = guides
    .map((s) => [s, score(s)])
    .filter((x) => x[1] > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
  const rows = []
  for (const file of all) {
    const path = terms(posix.basename(file))
    const lines = files[file].split('\n')
    const ranges = []
    for (let start = 0; start < lines.length; start += 24) {
      const chunk = lines.slice(start, start + 24)
      const text = chunk.map((l) => (l.length <= 500 ? l : '// long generated line omitted')).join('\n')
      if (text.trim()) ranges.push({ file, start: start + 1, text, score: score(text) })
    }
    if (!ranges.length) continue
    const lexical =
      score(file) * 2 +
      Math.max(...ranges.map((r) => r.score)) +
      common(path, terms(posix.basename(entry))) * 2
    let bonus = posix.dirname(entry) === posix.dirname(file) ? 2 : 0
    if (wiki) {
      if (adj.get(entry).has(file) || incoming.get(entry).has(file)) bonus += 10

      for (const d of adj.get(entry))
        if (adj.get(file).has(d)) bonus += 4 / Math.sqrt(incoming.get(d).size)
      for (const d of incoming.get(entry))
        if (incoming.get(file).has(d)) bonus += 3 / Math.sqrt(adj.get(d).size)
      if (path.size && related.some(([s]) => common(path, terms(s)) === path.size)) bonus += 3
    }
    ranges.sort((a, b) => b.score - a.score || a.start - b.start)
    for (const [i, r] of ranges.entries())
      rows.push({
        ...r,
        priority:
          (file === entry ? 16 : lexical + bonus) +
          r.score * 0.45 -
          i * 2.5 +
          (file === entry && i === 0 ? 100 : 0),
      })
  }
  return rows.sort(
    (a, b) => b.priority - a.priority || a.file.localeCompare(b.file, 'en') || a.start - b.start,
  )
}
