// Distributional retrieval without a remote embedding service. Keys and contents
// live only for the lifetime of a visibility-filtered library snapshot.
const indexes = new WeakMap<object, any>()
const norm = (x: string) => x.normalize('NFKC').trim().toLowerCase()
function tokens(text: string) {
  const set = new Set<string>()
  for (const m of norm(text).matchAll(/[\p{Script=Han}]+|[a-z][a-z0-9_-]{2,}/gu)) {
    const w = m[0]
    if (/^[a-z]/.test(w)) {
      if (!/^(the|and|for|with|from|are|this|that|you|use|when|can)$/.test(w)) set.add(w)
    } else for (let i = 1; i < w.length; i++) set.add(w.slice(i - 1, i + 1))
    if (set.size >= 160) break
  }
  return set
}
function build(rows) {
  const df = new Map(),
    docs = new Map()
  for (const p of rows) {
    if (p.stale) continue
    const terms = tokens([p.title, ...(p.meta.aliases ?? []), p.body.slice(0, 1400)].join(' '))
    docs.set(p.id, terms)
    for (const t of terms) df.set(t, (df.get(t) ?? 0) + 1)
  }
  const weight = (t) => Math.log((rows.length + 1) / df.get(t)) ** 2
  const norms = new Map()
  for (const [id, set] of docs) norms.set(id, Math.sqrt([...set].reduce((n, t) => n + weight(t), 0)))
  return { docs, weight, norms, df }
}
export function relatedContexts(rows, roots, task) {
  let index = indexes.get(rows)
  if (!index) {
    index = build(rows)
    indexes.set(rows, index)
  }
  const { docs, weight, norms, df } = index
  const query = tokens(task),
    out = []
  for (const root of [...roots.keys()].slice(0, 3)) {
    const seed = docs.get(root)
    if (!seed || !norms.get(root)) continue
    for (const [id, d] of docs) {
      if (roots.has(id) || !norms.get(id)) continue
      let dot = 0
      const shared = []
      for (const t of d)
        if (seed.has(t) && !query.has(t) && df.get(t) < rows.length) {
          dot += weight(t)
          shared.push(t)
        }
      const score = dot / (norms.get(id) * norms.get(root))
      if (shared.length >= 2 && score >= 0.09)
        out.push({ root, id, score, terms: shared.sort((a, b) => weight(b) - weight(a)).slice(0, 3) })
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 6)
}
export function ambiguous(rows) {
  const ids = new Map<string, Set<string>>(),
    collision = new Set<string>()
  for (const p of rows) {
    for (const name of [p.title, ...(p.meta.aliases ?? []), ...(p.aliases ?? [])]) {
      if (!name) continue
      const key = norm(name)
      if (!ids.has(key)) ids.set(key, new Set())
      ids.get(key).add(p.id)
    }
  }
  for (const items of ids.values()) if (items.size > 1) for (const id of items) collision.add(id)
  return collision
}
