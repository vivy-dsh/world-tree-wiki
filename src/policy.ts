import type { Fact, Piece } from './extract.ts'
import { digest } from './changes.ts'

// Keep explicit contracts before asking a small model to rank narrative text.
// Scan the entire source so a chunk boundary cannot reopen a fenced example.
function facet(s: string) {
  if (/deprecated|obsolete|removed in|since v?\d|弃用|废弃|不再支持|自.{0,8}版本/i.test(s)) return '时效'
  if (/depends on|imports? from|requires? [`'"]|calls? [`'"]|依赖|调用|转发至/i.test(s)) return '依赖'
  if (/except|unless|ignore|\ballow|only if|例外|除非|允许|仅当|忽略/i.test(s)) return '例外'
  if (/default|默认/i.test(s)) return '默认'
  if (/must|shall|require|disallow|forbid|invalid|必须|禁止|不得|需要|约束/i.test(s)) return '约束'
  if (/because|therefore|decided|为了|原因|决定|因此/i.test(s)) return '决策'
  if (/^(?:[-*+] )?[`"]|\boption\b|选项|参数/i.test(s)) return '配置'
  return '说明'
}
export function policy(body: string, path: string, pieces: Piece[]) {
  const contracts: Fact[] = [],
    narrative: Piece[] = []
  const groups = new Map<number, string[]>()
  const seen = new Set<string>()
  let heading = '',
    fence = '',
    front = false,
    offset = 0
  const title =
    (path
      .replace(/\.md$/i, '')
      .replace(/[^-\p{L}\p{N}_. ]/gu, ' ')
      .trim()
      .slice(-64)
      .trim() || 'Markdown') +
    ' ' +
    digest(pieces[0]?.ref.pageId ?? path).slice(0, 10)
  for (const [index, raw] of body
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .entries()) {
    const quote = raw.trim()
    if (index === 0 && quote === '---') {
      front = true
      continue
    }
    if (front) {
      if (quote === '---' || quote === '...') front = false
      continue
    }
    const mark = /^(`{3,}|~{3,})/.exec(quote)?.[1]
    if (fence) {
      if (mark?.startsWith(fence) && quote === mark) fence = ''
      continue
    }
    if (mark) {
      fence = mark
      continue
    }
    if (/^#{1,6}\s/.test(quote)) {
      heading = quote.replace(/^#+\s+/, '').slice(0, 100)
      continue
    }
    if (
      !quote ||
      /^:::|^<!--|^Examples? of |^!\[|^\|?[- :|]+$|^\[.*?\]\(.*?\)$/i.test(quote) ||
      quote.length < 6 ||
      seen.has(quote)
    )
      continue
    const fragments =
      quote.length <= 1200 && pieces.some((p) => p.text.includes(quote))
        ? [quote]
        : quote.split(/(?<=[。！？])|(?<=[.!?])\s+/u)
    for (const fragment of fragments) {
      const quote = fragment.trim()
      if (quote.length < 6 || quote.length > 1200 || seen.has(quote)) continue
      let i = pieces.findIndex((p, j) => j >= offset && p.text.includes(quote))
      if (i < 0) i = pieces.findIndex((p) => p.text.includes(quote))
      if (i < 0) continue
      offset = i
      seen.add(quote)
      const category = facet(quote)
      if (category === '说明') {
        if (!groups.has(i)) groups.set(i, [])
        groups.get(i).push(quote)
      } else
        contracts.push({
          title,
          kind: 'concept',
          quote,
          ref: pieces[i].ref,
          section: heading,
          facet: category,
        })
    }
  }
  for (const [i, lines] of groups) narrative.push({ ...pieces[i], text: lines.join('\n') })
  return { contracts, narrative, title }
}
