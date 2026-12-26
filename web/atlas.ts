namespace Atlas {
  type Page = { id: string; title: string; edges: string[]; evidenceEdges?: string[] }
  export function build(input: Page[]) {
    const pages = input.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    const index = new Map(pages.map((p, i) => [p.id, i]))
    const undirected = pages.map(() => new Set<number>())
    const incoming = pages.map(() => [] as number[])
    pages.forEach((p, i) => {
      for (const key of p.edges) {
        const j = index.get(key)
        if (j === undefined || j === i) continue
        undirected[i].add(j)
        undirected[j].add(i)
        incoming[j].push(i)
      }
    })
    const ids = graphCommunities(undirected.map((s) => [...s].sort((a, b) => a - b)))
    const grouped = new Map<number, Page[]>()
    const membership = new Map<string, number>()
    pages.forEach((p, i) => {
      const key = undirected[i].size ? ids[i] : -1
      membership.set(p.id, key)
      if (!grouped.has(key)) grouped.set(key, [])
      grouped.get(key).push(p)
    })
    const groups = Array.from(grouped, ([id, list]) => {
      const anchor = list.reduce((a, b) =>
        undirected[index.get(a.id)].size >= undirected[index.get(b.id)].size ? a : b,
      )
      return {
        id: String(id),
        title: (id < 0 ? '未连接' : anchor.title) + ' · ' + list.length,
        count: list.length,
      }
    }).sort((a, b) => b.count - a.count)
    function paths(start: string, kind: string, depth: number) {
      const root = index.get(start),
        seen = new Map<string, string[]>()
      if (root === undefined) return seen
      seen.set(start, [start])
      for (const [id, path] of seen) {
        if (path.length > depth) continue
        const i = index.get(id)
        const next =
          kind === 'in'
            ? incoming[i].map((j) => pages[j].id)
            : kind === 'out'
              ? pages[i].edges
              : kind === 'evidence'
                ? (pages[i].evidenceEdges ?? [])
                : [...undirected[i]].map((j) => pages[j].id)
        for (const target of next)
          if (index.has(target) && !seen.has(target)) seen.set(target, [...path, target])
      }
      return seen
    }
    return {
      groups,
      paths,
      member: (id: string) => String(membership.get(id)),
      page: (id: string) => pages[index.get(id)],
    }
  }
}
