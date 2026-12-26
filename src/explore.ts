import { relatedContexts, ambiguous } from './semantic.ts'
import { fail } from './library.ts'
import { tokenizeQuery } from '../vendor/understand/search-tokenizer.ts'

export function snippet(body: string, terms: string[]) {
  const lower = body.toLowerCase()
  const idx = terms.map((s) => lower.indexOf(s.toLowerCase())).filter((i) => i >= 0)
  const start = idx.length ? Math.max(0, Math.min(...idx) - 44) : 0
  return (
    (start ? '…' : '') +
    body
      .slice(start, start + 165)
      .replace(/\s+/g, ' ')
      .trim()
  )
}
type Question = {
  task: string
  known?: string[]
  concepts?: string[]
  budget?: number
  entry?: string
  semantic?: boolean
  scope?: string
}
export function explore(
  library,
  { task, known = [], concepts = [], budget = 1600, entry, semantic = false, scope }: Question,
) {
  if (
    typeof semantic !== 'boolean' ||
    (scope !== undefined && (typeof scope !== 'string' || scope.length > 120)) ||
    typeof task !== 'string' ||
    !task.trim() ||
    task.length > 256 ||
    !Number.isInteger(budget) ||
    budget < 128 ||
    budget > 8192 ||
    ![known, concepts].every(
      (list) =>
        Array.isArray(list) &&
        list.length <= 32 &&
        list.every((s) => typeof s === 'string' && s.length <= 128),
    )
  )
    fail(400, '请提供任务和 128–8192 的上下文预算')
  const matches = library
    .search(task)
    .filter((h) => h.reason === 'direct')
    .slice(0, 6)
  const { rows, byId } = library.snapshot()
  const roots = new Map<string, string>()
  if (entry && byId.has(entry)) roots.set(entry, '已知入口')
  for (const h of matches) roots.set(h.id, '关键词')
  for (const concept of concepts.slice(0, 3)) {
    if (!concept.trim()) continue
    for (const h of library
      .search(concept)
      .filter((x) => x.reason === 'direct')
      .slice(0, 2))
      if (!roots.has(h.id)) roots.set(h.id, '扩展词 · ' + concept)
  }
  const reverse = new Map<string, string[]>()
  for (const p of rows)
    for (const t of p.edges) {
      if (!reverse.has(t)) reverse.set(t, [])
      reverse.get(t).push(p.id)
    }
  const skip = new Set(known)
  const candidates = new Map()
  const push = (id, via, score, reason) => {
    const p = byId.get(id)
    if (!p || skip.has(id) || candidates.get(id)?.score >= score) return
    candidates.set(id, { id, score, reason, via })
  }
  let order = 0
  for (const [id, channel] of roots) {
    const p = byId.get(id)
    if (!p) continue
    const weight = 100 - 5 * order++
    const evidence = new Set(p.meta.claims?.map((c) => c.ref.pageId))
    push(id, [], weight, channel)
    for (const target of p.edges)
      push(
        target,
        [id],
        weight - (evidence.has(target) ? 12 : 23),
        evidence.has(target) ? '原文依据' : '直接引用',
      )
    for (const other of reverse.get(id) ?? []) push(other, [id], weight - 15, '反向引用')
    for (const target of p.edges.slice(0, 12)) {
      for (const other of (reverse.get(target) ?? []).slice(0, 24))
        if (other !== id) push(other, [id, target], weight - 37, '共享引用，待核验')
    }
  }
  if (semantic)
    for (const hit of relatedContexts(rows, roots, task))
      push(hit.id, [hit.root], 62 + 20 * hit.score, '语境相近，待核验 · ' + hit.terms.join('、'))
  const collisions = ambiguous(rows)
  const terms = tokenizeQuery(task)
  const items = []
  // UTF-8 byte length is a conservative cap for byte-backed tokenizers, not metered usage.
  const size = () => Buffer.byteLength(JSON.stringify(items))
  for (const c of [...candidates.values()].sort((a, b) => b.score - a.score)) {
    const p = byId.get(c.id)
    const current = p.meta.judgments?.length ? library.topics.timeline({ id: p.id, scope }).current : []
    const decision = current.length === 1 ? current[0] : undefined
    items.push({
      ...(collisions.has(p.id)
        ? { identity: p.path || [p.meta.folder, p.id].filter(Boolean).join('/') }
        : {}),
      ...(current.length > 1 ? { scopes: current.length, scopeRequired: true } : {}),
      ...(decision
        ? {
            ruling: {
              scope: decision.scope,
              from: decision.from,
              quote: decision.selected.quote.slice(0, 130),
              source: decision.selected.ref.pageId,
              revision: decision.selected.ref.revision,
            },
            scopes: current.length,
          }
        : {}),
      check: c.via.length ? '核对引用路径与适用范围' : '核对原文与当前版本',
      id: p.id,
      title: p.title,
      revision: p.version,
      reason: c.reason,
      via: c.via,
      excerpt: snippet(p.body, terms),
      stale: p.stale,
    })
    if (size() > budget) items.pop()
    if (items.length >= 16) break
  }
  return {
    items,
    bytes: size(),
    budget,
    candidates: candidates.size,
    truncated: candidates.size > items.length,
  }
}
