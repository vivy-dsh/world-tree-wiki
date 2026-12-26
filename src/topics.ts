import { fail } from './library.ts'
import { human } from './changes.ts'
export function topics(ops, snapshot, evidence) {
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
    return out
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
    const old = snapshot().byId.get(id)
    if (old && (old.meta.kind !== 'topic' || old.storage)) fail(409, '存在同名非主题页，请另选名称')
    const metadata = new Map([[id, { kind: 'topic', claims: facts }]])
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
      },
      actor,
      { metadata },
    )
  }
  return { prepare, publish }
}
