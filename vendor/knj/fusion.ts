// Extracted from dsh-knj-obsidian/src/drill.ts. See LICENSE.
// World Tree supplies document titles and body matches as the two rank lists.
type WikiCategory = string
type RetrievalCandidate = { id: string; category: string; matchedBy: string; snippet: string }
const RRF_K = 60
interface SeedDraft {
  id: string
  category: WikiCategory
  matchedBy: string
  sources: string[]
  snippet: string
  rrf: number
  candidate?: RetrievalCandidate
}

/**
 * 名次级 RRF 融合：两路各自按名次贡献 1/(60+rank)，同页累加。
 * 为什么用排名级而不是分数加权：词面分是 0–13 的自定义分、语义分是 QMD 的融合分数，
 * 两者量纲不可比，加权和等于把不可比的分相加（D4）。
 */
export function fuseSeedRanks(
  word: readonly RetrievalCandidate[],
  body: readonly { id: string; category: WikiCategory }[],
): SeedDraft[] {
  const drafts = new Map<string, SeedDraft>()
  const push = (
    id: string,
    category: WikiCategory,
    channel: string,
    rank: number,
    extra: Partial<SeedDraft>,
  ) => {
    const gain = 1 / (RRF_K + rank)
    const hit = drafts.get(id)
    if (hit) {
      hit.rrf += gain
      if (!hit.sources.includes(channel)) hit.sources.push(channel)
      if (!hit.candidate && extra.candidate) {
        hit.candidate = extra.candidate
        hit.matchedBy = extra.matchedBy ?? hit.matchedBy
        hit.snippet = extra.snippet ?? hit.snippet
      }
      return
    }
    drafts.set(id, {
      id,
      category,
      matchedBy: extra.matchedBy ?? 'body',
      sources: [channel],
      snippet: extra.snippet ?? '',
      rrf: gain,
      candidate: extra.candidate,
    })
  }

  word.forEach((c, i) =>
    push(c.id, c.category, c.matchedBy, i + 1, {
      candidate: c,
      matchedBy: c.matchedBy,
      snippet: c.snippet,
    }),
  )
  body.forEach((s, i) => push(s.id, s.category, 'body', i + 1, { matchedBy: 'body', snippet: '' }))
  return [...drafts.values()]
}
