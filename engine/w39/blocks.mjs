export function parse(text, code) {
  const risk = text.match(/^RISK: *(.*)$/im)?.[1] ?? ''
  const quote = text.match(/^QUOTE: *(.*)$/im)?.[1] ?? ''
  const edits = []
  const lines = code.split('\n')
  for (const m of text.matchAll(/^<{4,} SEARCH *\n([\s\S]*?)\n^={4,} *\n([\s\S]*?)^>{4,} REPLACE/gm)) {
    const search = m[1].split('\n').map((s) => s.trim())
    const found = lines.map((s, i) => i).filter((i) => search.every((s, j) => lines[i + j]?.trim() === s))
    if (found.length !== 1) return { risk, quote, edits: [] }
    edits.push({ start: found[0] + 1, end: found[0] + search.length, body: m[2].replace(/\n$/, '') })
  }
  if (edits.length !== (text.match(/^<{4,} SEARCH/gm)?.length ?? 0)) return { risk, quote, edits: [] }
  return { risk, quote, edits }
}
