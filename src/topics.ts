import { fail } from './library.ts'
import { ambiguous } from './semantic.ts'
import { human } from './changes.ts'
function instant(x) {
  if (
    typeof x !== 'string' ||
    !/^\d{4}-\d\d-\d\d(?:T.*(?:Z|[+-]\d\d:\d\d))?$/.test(x) ||
    !Number.isFinite(Date.parse(x))
  )
    fail(400, '日期无效')
  return new Date(x).toISOString()
}
export function topics(ops, snapshot, evidence, db) {
  function prepare({ query, id }: any) {
    if (typeof query !== 'string' || !query.trim() || query.length > 128) fail(400, '需要主题关键词')
    const out = []
    const seen = new Set()
    for (const hit of evidence(query, null)) {
      if (hit.id === id || seen.has(hit.id) || ops.meta(hit.id, hit.version).kind === 'topic') continue
      const line = hit.text
        .split(/\r?\n/)
        .find((x) => x.toLowerCase().includes(query.toLowerCase()) && x.trim().length > 0)
      if (!line) continue
      const start = Math.max(0, line.toLowerCase().indexOf(query.toLowerCase()) - 80)
      out.push({ ref: hit.ref, quote: line.slice(start, start + 420).trim() })
      seen.add(hit.id)
      if (out.length >= 12) break
    }
    const { rows, byId } = snapshot()
    const conflicts = ambiguous(rows)
    return out.map((x) =>
      conflicts.has(x.ref.pageId) ? { ...x, identity: byId.get(x.ref.pageId)?.path || x.ref.pageId } : x,
    )
  }
  function publish(input, actor = human) {
    ops.authorize(actor, 'commit')
    const { id, expected, claims, reason, idempotencyKey } = input
    if (
      !Array.isArray(claims) ||
      !claims.length ||
      claims.length > 32 ||
      !Number.isSafeInteger(expected) ||
      expected < 0
    )
      fail(400, '请选择 1–32 条依据并提供版本')
    const facts = claims.map(({ ref, quote }) => {
      if (
        !ref?.chunkId ||
        ref.pageId === id ||
        typeof quote !== 'string' ||
        !quote.trim() ||
        quote.length > 1024
      )
        fail(400, '需要可回查的来源原句')
      const source = ops.resolve(ref)
      if (!source.text.includes(quote) || ops.meta(ref.pageId, ref.revision).kind === 'topic')
        fail(409, '请直接引用原文，不能引用衍生主题或改写原句')
      return { ref: ops.ref(ref.pageId, ref.revision, ref.chunkId), quote }
    })
    const { byId } = snapshot()
    const old = byId.get(id)
    const ids = [...new Set<string>(facts.map((f) => f.ref.pageId))]
    const collisions = ambiguous(ids.map((id) => byId.get(id)).filter(Boolean))
    if (
      collisions.size &&
      ![...collisions].every((k) =>
        old?.meta.claims?.some((c) => c.ref.pageId === k && c.ref.revision === byId.get(k)?.version),
      ) &&
      (!Array.isArray(input.confirmIds) || ![...collisions].every((k) => input.confirmIds.includes(k)))
    )
      fail(409, '存在同名资料，请核对具体来源 ID 后通过 confirmIds 明确选择，或移除无关来源')
    if (old && (old.meta.kind !== 'topic' || old.storage)) fail(409, '存在同名非主题页，请另选名称')
    const same = (a, b) =>
      a.quote === b.quote &&
      a.ref.pageId === b.ref.pageId &&
      a.ref.revision === b.ref.revision &&
      a.ref.chunkId === b.ref.chunkId
    const before = old?.meta.claims ?? []
    const positions = before.map((item) => facts.findIndex((f) => same(item, f)))
    if (facts.some((f, i) => facts.findIndex((item) => same(item, f)) !== i))
      fail(400, '请移除重复的原句')
    let judgments =
      facts.length === before.length && !positions.includes(-1)
        ? (old?.meta.judgments ?? []).map((j) => ({ ...j, index: positions[j.index] }))
        : []
    const choice = input.decision
    if (choice !== undefined) {
      if (
        !Number.isInteger(choice?.index) ||
        !facts[choice.index] ||
        typeof choice.scope !== 'string' ||
        !choice.scope.trim() ||
        choice.scope.length > 120
      )
        fail(400, '需要采信条款和适用范围')
      const scope = choice.scope.trim()
      const from = instant(choice.from)
      const until = choice.until ? instant(choice.until) : null
      if (until && until <= from) fail(400, '失效时间必须晚于生效时间')
      judgments = judgments.filter((j) => !(j.scope === scope && j.from === from))
      judgments.push({ scope, from, until, index: choice.index, reason, actor: actor.id })
      if (judgments.length > 256) fail(409, '请拆分主题范围')
    }
    const metadata = new Map([[id, { kind: 'topic', claims: facts, judgments }]])
    return ops.apply(
      {
        changes: [
          {
            op: expected ? 'update' : 'create',
            ...(expected ? { pageId: id } : { slug: id }),
            expected,
            body: old?.manual ?? '# ' + id,
          },
        ],
        reason,
        idempotencyKey,
        evidence: facts.map((f) => f.ref),
        topic: facts,
        decision: choice ?? null,
      },
      actor,
      { metadata },
    )
  }
  function timeline({ id, at, knownAt, scope }: any) {
    const page = snapshot().byId.get(id)
    if (!page || page.meta.kind !== 'topic') fail(404, '未找到主题')
    const now = new Date().toISOString()
    const valid = at ? instant(at) : now
    const known = knownAt ? instant(knownAt) : now
    const row = db
      .prepare(
        "SELECT version FROM attributes WHERE id=? AND json_extract(data,'$.recordedAt')<=? ORDER BY version DESC LIMIT 1",
      )
      .get(id, known)
    if (!row) return { current: [], history: [], valid, known }
    const meta = row.version === page.version ? page.meta : ops.meta(id, row.version)
    const history = (meta.judgments ?? [])
      .filter((j) => !scope || scope === j.scope)
      .sort((a, b) => b.from.localeCompare(a.from))
      .map((j) => ({ ...j, selected: meta.claims[j.index] }))
    const active = new Map()
    for (const j of history) if (j.from <= valid && !active.has(j.scope)) active.set(j.scope, j)
    return {
      current: [...active.values()].filter((j) => !j.until || j.until > valid),
      history,
      revision: row.version,
      valid,
      known,
      claims: meta.claims,
    }
  }
  return { prepare, publish, timeline }
}
