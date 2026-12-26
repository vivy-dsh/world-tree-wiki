const PUNCTUATION = /[\s，。！？、；：""''（）()【】[\]{}·,.!?;:"'`~@#$%^&*+=|\\/<>-]+/g

function normalize(text) {
  return String(text ?? '').toLowerCase().replace(PUNCTUATION, '')
}

/** Character bigrams; CJK text has no word boundaries, so bigrams are the cheap unit. */
export function bigrams(text) {
  const value = normalize(text)
  const grams = new Set()
  if (value.length === 1) grams.add(value)
  for (let index = 0; index + 1 < value.length; index += 1) grams.add(value.slice(index, index + 2))
  return grams
}

export function queryCoverage(query, text) {
  const left = bigrams(query)
  if (left.size === 0) return { coverage: 0, shared: 0 }
  const right = bigrams(text)
  if (right.size === 0) return { coverage: 0, shared: 0 }
  let shared = 0
  for (const gram of left) if (right.has(gram)) shared += 1
  // A memory cannot be expected to cover more than it contains. Without this, short
  // notes are unreachable from long questions even when they are the answer.
  const denominator = Math.min(left.size, Math.max(right.size, 1))
  return { coverage: shared / denominator, shared }
}
