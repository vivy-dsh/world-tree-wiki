// Run after npm run build. Supply a Git archive of Markdown and a new output directory.
import fs from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { openSpaces } from '../dist/src/space.js'
import { createHandler } from '../dist/src/server.js'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
const [input, output, ...counts] = process.argv.slice(2)
if (!input || !output || fs.existsSync(output)) throw Error('Need source and an unused output path')
const base = resolve(output)
fs.mkdirSync(base)
const sha = (data) => createHash('sha256').update(data).digest('hex')
const seen = new Set()
const items = fs
  .readdirSync(input, { recursive: true })
  .filter((p) => p.endsWith('.md'))
  .sort()
  .map((p) => {
    const file = join(input, p),
      body = fs.readFileSync(file),
      id = sha(body)
    return { file, p, id, bytes: body.length, rank: sha(p.replaceAll('\\', '/')) }
  })
  .filter((x) => !seen.has(x.id) && seen.add(x.id))
  .sort((a, b) => a.rank.localeCompare(b.rank))
const log = (type, data) => {
  const row = JSON.stringify({ type, ...data })
  console.log(row)
  fs.appendFileSync(join(base, 'results.jsonl'), row + '\n')
}
const round = (n) => Math.round(n * 10) / 10
const now = () => performance.now()
const elapsed = (t) => round(now() - t)
const summary = (a) => {
  const s = [...a].sort((a, b) => a - b)
  return {
    n: s.length,
    median: (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2,
    p95: s[Math.ceil(s.length * 0.95) - 1],
    max: s.at(-1),
  }
}
log('source', { unique: items.length, node: process.version })
for (const count of counts.length ? counts.map(Number) : [100, 500, 1000, 2000]) {
  if (!Number.isSafeInteger(count) || count < 1) throw Error('Expected positive sample size')
  const batch = items.slice(0, count)
  const dir = join(base, String(count)),
    root = join(dir, 'vault'),
    data = join(dir, 'store')
  fs.mkdirSync(data, { recursive: true })
  for (const { file, p } of batch) {
    const dest = join(root, p)
    fs.mkdirSync(dirname(dest), { recursive: true })
    fs.copyFileSync(file, dest, fs.constants.COPYFILE_EXCL)
  }
  const dbFile = join(data, 'test.sqlite')
  let spaces = openSpaces(dbFile),
    lib = spaces.get()
  let t = now()
  const [mount] = lib.files.manage({ action: 'bind', root })
  log('index', {
    count,
    submitted: batch.length,
    bytes: batch.reduce((n, x) => n + x.bytes, 0),
    indexed: mount.count,
    ms: elapsed(t),
    state: mount.state,
    rssMiB: round(process.memoryUsage().rss / 1048576),
  })
  if (!mount.count) throw Error('empty mount')
  t = now()
  const docs = lib.search()
  const graphMs = elapsed(t)
  const coverage = new Set(docs.map((d) => d.path))
  const skipped = batch.filter((x) => !coverage.has(x.p.replaceAll('\\', '/')))
  fs.writeFileSync(join(dir, 'excluded.json'), JSON.stringify(skipped.map((x) => x.p)))
  log('graph', {
    count,
    ms: graphMs,
    nodes: docs.length,
    edges: docs.reduce((n, d) => n + d.edges.length, 0),
    unresolved: docs.reduce((n, d) => n + d.missing.length, 0),
    skipped: skipped.length,
  })
  spaces.close()
  t = now()
  spaces = openSpaces(dbFile)
  lib = spaces.get()
  log('restart', { count, ms: elapsed(t), indexed: lib.files.list()[0].count })
  const server = createServer(createHandler(spaces, {}, '', null))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const api = 'http://127.0.0.1:' + server.address().port + '/api/v2/libraries/default/'
  async function get(route) {
    const res = await fetch(api + route)
    if (!res.ok) throw Error('HTTP ' + res.status)
    return res.json()
  }
  try {
    const queries = [
      'session',
      '工具',
      'provider',
      'AGENTS.md',
      'context',
      '持久化',
      'OpenAI',
      'migration',
      'websocket',
      'ZzNoMatch97531',
    ]
    const samples = []
    for (const q of queries) {
      t = now()
      const { pages } = await get('pages?q=' + encodeURIComponent(q))
      samples.push({ q, ms: elapsed(t), hits: pages.length })
    }
    log('search', { count, ...summary(samples.map((x) => x.ms)), samples })
    const times = []
    for (let i = 0; i < 3; i++) {
      t = now()
      const r = await get('pages')
      times.push(elapsed(t))
      if (!i)
        log('payload', {
          count,
          nodes: r.pages.length,
          preview: r.graph.length,
          bytes: Buffer.byteLength(JSON.stringify(r)),
        })
    }
    log('pages', { count, ms: times })
    const doc = docs.find((d) => d.path.endsWith('.md') && fs.statSync(join(root, d.path)).size < 4096)
    t = now()
    await get('page?passive=1&id=' + doc.id)
    log('read', { count, ms: elapsed(t) })
    const file = join(root, doc.path),
      before = fs.readFileSync(file)
    const marker = 'WTreeProbe81271234'
    try {
      t = now()
      fs.appendFileSync(file, '\n\n' + marker + '\n')
      await delay(400)
      let changed = false
      try {
        changed = lib.files.read(doc.id)?.version === doc.version + 1
      } catch {}
      const wait = elapsed(t)
      t = now()
      const hits = lib.search(marker)
      log('edit', {
        count,
        watchObserved: changed,
        wait,
        searchMs: elapsed(t),
        hit: hits[0]?.id === doc.id,
        version: hits[0]?.version,
        rank: hits.findIndex((p) => p.id === doc.id) + 1,
        matchedVersion: hits.find((p) => p.id === doc.id)?.version,
      })
    } finally {
      fs.writeFileSync(file, before)
    }
    await delay(500)
    if (count >= 1000) {
      t = now()
      const result = await Promise.all(
        queries.slice(0, 4).map(async (q) => {
          await get('pages?q=' + encodeURIComponent(q))
          return elapsed(t)
        }),
      )
      log('burst', { count, ms: result, rssMiB: round(process.memoryUsage().rss / 1048576) })
    }
    log('end', { count, jobs: lib.jobs.list().length, policy: mount.strategy })
  } finally {
    server.close()
    spaces.close()
  }
}
