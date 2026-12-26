import fs from 'node:fs'
import { resolve, join, posix } from 'node:path'
import { performance } from 'node:perf_hooks'
import { openSpaces } from '../dist/src/space.js'
import { isSensitiveText } from '../dist/src/vault/recall/sensitive.mjs'
import { tokenizeQuery } from '../dist/vendor/understand/search-tokenizer.js'
const dir = resolve(process.argv[2])
const spaces = openSpaces(join(dir, 'store/test.sqlite'))
try {
  const db = spaces.get()
  const times = {}
  function timed(k, fn) {
    const t = performance.now()
    const v = fn()
    times[k] = Math.round(performance.now() - t)
    return v
  }
  timed('refresh', () => db.files.rows())
  const { rows } = timed('snapshot', () => db.snapshot())
  const paths = new Set(rows.filter((p) => p.path).map((p) => p.path))
  const count = {}
  const add = (k) => (count[k] = (count[k] ?? 0) + 1)
  for (const file of JSON.parse(fs.readFileSync(join(dir, 'excluded.json'), 'utf8'))) {
    const raw = fs.readFileSync(join(dir, 'vault', file))
    add(
      file.split(/[\\/]/).some((s) => s.startsWith('.'))
        ? 'hidden'
        : raw.length > 262144
          ? 'large'
          : isSensitiveText(raw.toString())
            ? 'sensitive'
            : 'other',
    )
  }
  const pairs = new Set(),
    correct = new Set(),
    linked = new Set(),
    docPath = new Map(rows.map((d) => [d.id, d.path]))
  for (const p of rows) {
    if (!p.path) continue
    for (const k of p.missing) {
      if (!p.links.some((l) => l.target.split('#')[0] === k + '.md')) {
        add('otherLink')
        continue
      }
      const name = k + '.md'
      if (!name.toLowerCase().endsWith('.md')) {
        add('otherLink')
        continue
      }
      let target
      try {
        target = posix.normalize(posix.join(posix.dirname(p.path), decodeURIComponent(name)))
      } catch {
        add('otherLink')
        continue
      }
      if (paths.has(target)) {
        add('missedRelative')
        pairs.add(p.id + ' ' + target)
      } else add('noExactTarget')
    }
    for (const link of p.links) {
      if (link.wiki) continue
      const name = link.target.split('#')[0].split('?')[0]
      if (!/\.md$/i.test(name)) continue
      let target
      try {
        target = posix.normalize(posix.join(posix.dirname(p.path), decodeURIComponent(name)))
      } catch {
        continue
      }
      if (!paths.has(target)) continue
      correct.add(p.id + ' ' + target)
      if (p.edges.some((id) => docPath.get(id) === target)) {
        add('relativeResolved')
        linked.add(p.id + ' ' + target)
      } else add('relativeNotResolved')
    }
  }
  console.log(
    JSON.stringify({
      rows: rows.length,
      count,
      distinctMissingPairs: pairs.size,
      relativePairs: correct.size,
      resolvedPairs: linked.size,
    }),
  )
  for (const q of ['zznomatch97531', 'ZzNoMatch97531', 'oakvaultkestrel', 'session', 'websocket']) {
    const result = timed(q, () => db.search(q))
    console.log(
      JSON.stringify({
        q,
        tokens: tokenizeQuery(q),
        hit: result.length,
        direct: result.filter((d) => d.reason === 'direct').length,
        exact: rows.filter((d) => d.body.toLowerCase().includes(q.toLowerCase())).length,
        ms: times[q],
      }),
    )
  }
  console.log(JSON.stringify(times))
} finally {
  spaces.close()
}
