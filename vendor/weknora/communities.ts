// Copyright (C) 2026 Tencent. MIT, see LICENSE. Extracted from wikiGraphLayout.ts b2d3bbe7.
/** Deterministic multi-level Louvain over an undirected, unweighted graph.
 * Returns a community index per node; callers must pass nodes in a stable
 * order because ties are resolved by index.
 */
function graphCommunities(neighbors: readonly (readonly number[])[]): number[] {
  const n = neighbors.length
  let membership = Array.from({ length: n }, (_, i) => i)
  // Level graph: weighted adjacency between super-nodes plus the weight of
  // edges already collapsed inside each super-node.
  let weights: Map<number, number>[] = neighbors.map(list => {
    const row = new Map<number, number>()
    for (const j of list) row.set(j, (row.get(j) ?? 0) + 1)
    return row
  })
  let inner = new Array<number>(n).fill(0)
  for (;;) {
    const size = weights.length
    const degree = weights.map((row, i) => [...row.values()].reduce((sum, w) => sum + w, 0) + 2 * inner[i]!)
    const total = degree.reduce((sum, d) => sum + d, 0)
    if (!total) break
    const community = Array.from({ length: size }, (_, i) => i)
    const tot = [...degree]
    let movedAny = false
    for (let pass = 0; pass < 32; pass++) {
      let moved = false
      for (let i = 0; i < size; i++) {
        const own = community[i]!
        const links = new Map<number, number>()
        for (const [j, w] of weights[i]!) links.set(community[j]!, (links.get(community[j]!) ?? 0) + w)
        tot[own] -= degree[i]!
        let best = own, bestGain = (links.get(own) ?? 0) - tot[own]! * degree[i]! / total
        for (const c of [...links.keys()].sort((a, b) => a - b)) {
          const gain = links.get(c)! - tot[c]! * degree[i]! / total
          if (gain > bestGain + 1e-9) { best = c; bestGain = gain }
        }
        tot[best] += degree[i]!
        if (best !== own) { community[i] = best; moved = true; movedAny = true }
      }
      if (!moved) break
    }
    if (!movedAny) break
    const renumber = new Map<number, number>()
    for (const c of community) if (!renumber.has(c)) renumber.set(c, renumber.size)
    const next = Array.from({ length: renumber.size }, () => new Map<number, number>())
    const nextInner = new Array<number>(renumber.size).fill(0)
    for (let i = 0; i < size; i++) {
      const ci = renumber.get(community[i]!)!
      nextInner[ci] += inner[i]!
      for (const [j, w] of weights[i]!) {
        const cj = renumber.get(community[j]!)!
        // Each undirected edge appears in both rows; count it once inside.
        if (ci === cj) nextInner[ci] += w / 2
        else next[ci]!.set(cj, (next[ci]!.get(cj) ?? 0) + w)
      }
    }
    membership = membership.map(c => renumber.get(community[c]!)!)
    weights = next; inner = nextInner
    if (renumber.size === size) break
  }
  return membership
}
