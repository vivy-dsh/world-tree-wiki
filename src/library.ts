import { migrate, checkedBackup } from './space.ts'
import { changes } from './changes.ts'
import { compiler } from './jobs.ts'
import { renderClaims } from './extract.ts'
import { lifecycle } from './lifecycle.ts'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { parsePage } from '../vendor/wiki/parse.ts'
import { tokenizeQuery } from '../vendor/understand/search-tokenizer.ts'
import { relatedHits } from '../vendor/knj/related-check.ts'
import { fuseSeedRanks } from '../vendor/knj/fusion.ts'
import { clip } from '../vendor/weknora/render.ts'

export function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status })
}

export type PageInput = { id: string; version: number; body: string; restore?: number }
function parse(id: string, body: string) {
  try {
    return parsePage(id + '.md', body)
  } catch {
    fail(400, 'Markdown 或 YAML 格式有误')
  }
}

export function openLibrary(file: string, seed = true, libraryId = 'default', legacy = true) {
  const db = new DatabaseSync(file)
  migrate(db, file)
  db.exec(
    'CREATE TABLE IF NOT EXISTS revisions(id TEXT, version INTEGER, body TEXT, saved TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(id,version))',
  )
  const insert = db.prepare('INSERT INTO revisions(id,version,body) VALUES(?,?,?)')
  db.exec('BEGIN IMMEDIATE')
  try {
    if (seed && !db.prepare('SELECT 1 FROM revisions LIMIT 1').get()) {
      for (const id of ['audit', 'ledger', 'payments', 'ADR17', 'orders'])
        insert.run(id, 1, readFileSync(new URL('../examples/' + id + '.md', import.meta.url), 'utf8'))
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }

  const revision = {
    get: (id, v) =>
      db
        .prepare(
          'SELECT r.*,p.hash,p.action,p.restored FROM revisions r LEFT JOIN publications p USING(id,version) WHERE id=? AND version=?',
        )
        .get(id, v),
  }
  let ops: ReturnType<typeof changes>
  const wiki = lifecycle(db, { snapshot, parse, revision, insert, validate, getOps: () => ops })
  ops = changes(db, libraryId, { validate, snapshot, revision }, legacy)
  const jobs = compiler(db, libraryId, ops, snapshot)
  const all = db.prepare(
    "SELECT * FROM heads WHERE action!='archive' ORDER BY saved DESC, (SELECT rowid FROM revisions r WHERE r.id=heads.id AND r.version=heads.version) DESC",
  )
  const history = db.prepare(
    'SELECT version,saved,action,restored FROM revisions LEFT JOIN publications USING(id,version) WHERE id=? ORDER BY version DESC',
  )
  function validate({ id, body, version }: PageInput) {
    if (
      typeof id !== 'string' ||
      !/^[-\p{L}\p{N}_. ]{1,100}$/u.test(id) ||
      !id.trim() ||
      typeof body !== 'string' ||
      !body.trim() ||
      Buffer.byteLength(body) > 262144 ||
      !Number.isSafeInteger(version) ||
      version < 0
    )
      fail(400, '需要有效的文档名、正文和版本，正文上限 256 KiB')
    return parse(id, body)
  }
  function save(input: PageInput, preview = false) {
    const { id, version, body } = input
    const parsed = validate(input)
    if (preview) {
      const { rows, byId } = snapshot()
      const current = byId.get(id)
      const similar = relatedHits(
        { listPagesReadonly: () => rows, readPage: (key) => byId.get(key) },
        new Set(),
        { id, title: parsed.title, category: 'wiki', body },
      )
      return {
        title: parsed.title,
        conflict: (current?.version ?? 0) !== version,
        operation: current ? 'update' : 'create',
        similar,
        links: parsed.links.map((l) => l.target),
      }
    }
    return wiki.write(input)
  }
  function snapshot() {
    type Row = { id: string; version: number; body: string; hash: string | null }
    const heads = all.all() as Row[]
    const versions = new Map(heads.map((r) => [r.id, r.version]))
    const rows = heads.map((row) => {
      const meta = ops.meta(row.id, row.version)
      const claims = meta.claims ?? []
      const active = claims.filter(
        (c) => c.ref.libraryId === libraryId && versions.get(c.ref.pageId) === c.ref.revision,
      )
      const body = row.body + renderClaims(active)
      return {
        ...parse(row.id, body),
        ...row,
        manual: row.body,
        body,
        meta: { ...meta, claims: active },
        stale: claims.length - active.length,
        category: 'wiki',
        edges: [] as string[],
        missing: [] as string[],
      }
    })
    const byId = new Map(rows.map((p) => [p.id, p]))
    for (const p of rows) {
      p.edges = []
      p.missing = []
      for (const l of p.links) {
        const key = l.target.split('#')[0].replace(/\.md$/i, '')
        if (!key) continue
        const matches = byId.has(key)
          ? [byId.get(key)]
          : rows.filter((r) => [r.title, r.meta.slug, ...r.meta.aliases, ...r.aliases].includes(key))
        if (matches.length === 1) p.edges.push(matches[0].id)
        else p.missing.push(key)
      }
      p.edges = [...new Set(p.edges)]
    }
    return { rows, byId }
  }
  const summary = (p) => ({
    id: p.id,
    title: p.title,
    ref: ops.ref(p.id, p.version),
    meta: p.meta,
    version: p.version,
    edges: p.edges,
    missing: p.missing,
  })
  function search(q = '') {
    const { rows } = snapshot()
    const terms = tokenizeQuery(q)
    const scored = rows.map((p) => {
      const head = [p.id, p.meta.slug, p.meta.folder, ...p.meta.aliases, p.title, ...p.aliases, ...p.tags]
        .join(' ')
        .toLowerCase()
      const text = p.body.toLowerCase()
      const count = (value) => terms.filter((t) => value.includes(t)).length
      const headline = count(head)
      const body = count(text)
      return { ...summary(p), headline, body, excerpt: clip(p.body, 150).text }
    })
    if (!q.trim()) return scored.map(({ headline, body, ...p }) => ({ ...p, score: 0, reason: 'direct' }))
    // Fuse independent title/tag and body rankings, then follow explicit links once.
    const rank = (key) =>
      scored
        .filter((p) => p[key] > 0)
        .sort((a, b) => b[key] - a[key])
        .map((p) => ({ id: p.id, category: 'wiki', matchedBy: key, snippet: p.excerpt }))
    const fused = fuseSeedRanks(rank('headline'), rank('body')).sort((a, b) => b.rrf - a.rrf)
    const index = new Map(scored.map(({ headline, body, ...p }) => [p.id, p]))
    const direct = fused.map((hit) => ({
      ...index.get(hit.id),
      score: hit.rrf,
      reason: 'direct',
      channels: hit.sources,
    }))
    const from = new Map()
    for (const p of direct.slice(0, 3)) for (const id of p.edges) if (!from.has(id)) from.set(id, p.id)
    return [
      ...direct,
      ...scored
        .filter((p) => !p.headline && !p.body && from.has(p.id))
        .slice(0, 6)
        .map((p) => ({ ...index.get(p.id), score: 0, reason: 'neighbor', from: from.get(p.id) })),
    ]
  }
  function read(id: string, version?: number) {
    const { byId, rows } = snapshot()
    const p = byId.get(id)
    if (!p) fail(404, '页面不存在')
    if (version !== undefined)
      return (
        (revision.get(id, version) as { id: string; body: string; version: number }) ??
        fail(404, '版本不存在')
      )
    const related = relatedHits(
      { listPagesReadonly: () => rows, readPage: (key) => byId.get(key) },
      new Set(p.edges),
      p,
    )
    return {
      ...summary(p),
      targets: Object.fromEntries(
        p.links.map((l) => {
          const name = l.target.split('#')[0].replace(/\.md$/i, '')
          return [
            name,
            p.edges.find((e) => {
              const t = byId.get(e)
              return t && [e, t.title, t.meta.slug, ...t.aliases, ...t.meta.aliases].includes(name)
            }),
          ]
        }),
      ),
      manual: p.manual,
      stale: p.stale,
      hash: p.hash,
      body: p.body,
      related,
      history: history.all(id),
      backlinks: rows.filter((r) => r.edges.includes(id)).map((r) => r.id),
    }
  }
  return {
    jobs,
    ...wiki,
    ...ops,
    libraryId,
    snapshot,
    backup: (path: string) => checkedBackup(db, path),
    read,
    save,
    search,
    close: () => {
      jobs.close()
      db.close()
    },
  }
}
