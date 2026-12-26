import { explore, snippet } from './explore.ts'
import { topics } from './topics.ts'
import { posix } from 'node:path'
import { markdown } from './markdown.ts'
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

import { tickets } from './tickets.ts'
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

  const files = markdown(db, file)
  const revision = {
    files,
    get: (id, v) =>
      files.read(id, v) ??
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
      files.status(id) ||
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
  let cached: { tag: string; state: { rows: any[]; byId: Map<string, any> } } | undefined
  function snapshot() {
    const mounted = files.rows()
    const current = all.all()
    const tag = JSON.stringify([files.generation(), current.map((r) => [r.id, r.version])])
    if (!db.isTransaction && cached?.tag === tag) return cached.state
    const heads: any[] = [...current.filter((r) => !ops.isolated(r.id, r.version)), ...mounted]
    const versions = new Map(heads.map((r) => [r.id, r.version]))
    const rows = heads.map((row) => {
      const meta = ops.meta(row.id, row.version)
      if (row.storage)
        Object.assign(meta, {
          kind: 'markdown',
          slug: row.path.replace(/\.md$/i, ''),
          folder: row.path.split('/').slice(0, -1).join('/'),
          aliases: [row.path.split('/').pop().replace(/\.md$/i, '')],
        })
      const claims = meta.claims ?? []
      const active = claims.filter(
        (c) =>
          c.ref.libraryId === libraryId &&
          (versions.get(c.ref.pageId) === c.ref.revision || files.retained(c.ref.pageId, c.ref.revision)),
      )
      const body = row.body + renderClaims(active)
      return {
        ...(row.parsed ?? parse(row.id, body)),
        ...row,
        manual: row.body,
        targets: Object.create(null),
        headlineIndex: [
          row.id,
          meta.slug,
          meta.folder,
          ...meta.aliases,
          row.parsed?.title,
          ...(row.parsed?.aliases ?? []),
          ...(row.parsed?.tags ?? []),
        ]
          .join(' ')
          .toLowerCase(),
        bodyIndex: body.toLowerCase(),
        excerpt: clip(body, 150).text,
        body,
        meta: {
          ...meta,
          claims: active,
          judgments: active.length === claims.length ? meta.judgments : undefined,
        },
        stale: claims.length - active.length,
        category: 'wiki',
        edges: [] as string[],
        missing: [] as string[],
      }
    })
    const byId = new Map<string, any>(rows.map((p) => [p.id, p]))
    const names = new Map<string, Set<string>>(),
      paths = new Map<string, string>()
    for (const p of rows) {
      if (p.path) paths.set(p.mountId + '/' + p.path, p.id)
      for (const key of [p.title, p.meta.slug, ...p.meta.aliases, ...p.aliases]) {
        if (!names.has(key)) names.set(key, new Set())
        names.get(key).add(p.id)
      }
    }
    for (const p of rows) {
      p.edges = (p.meta.claims ?? []).map((c) => c.ref.pageId).filter((id) => byId.has(id))
      p.missing = []
      for (const link of p.links) {
        const raw = link.target.split('#')[0]
        const key = raw.replace(/\.md$/i, '')
        if (!key) continue
        let target: string | undefined
        if (p.path && !link.wiki) {
          let rel = ''
          try {
            rel = decodeURIComponent(raw.split('?')[0])
          } catch {}
          if (rel && !/^(?:[\\/]|[a-z][\w+.-]*:)/i.test(rel)) {
            const path = posix.normalize(posix.join(posix.dirname(p.path), rel))
            if (path !== '..' && !path.startsWith('../')) target = paths.get(p.mountId + '/' + path)
          }
        } else {
          const match = names.get(key)
          target = byId.has(key) ? key : match?.size === 1 ? match.values().next().value : undefined
        }
        if (target) {
          p.edges.push(target)
          p.targets[key] = target
        } else p.missing.push(key)
      }
      p.edges = [...new Set(p.edges)]
    }
    const state = { rows, byId }
    if (!db.isTransaction) cached = { tag, state }
    return state
  }
  const summary = (p) => ({
    evidenceEdges: [
      ...new Set((p.meta.claims ?? []).map((c) => c.ref.pageId).filter((id) => p.edges.includes(id))),
    ],
    ...(p.storage
      ? {
          storage: p.storage,
          mountId: p.mountId,
          path: p.path,
          access: p.access,
          strategy: p.strategy,
          contentHash: p.contentHash,
        }
      : { storage: 'sqlite' }),
    stale: p.stale,
    sourceStates: [
      ...new Set(
        (p.meta.claims ?? []).map((c) => files.status(c.ref.pageId)).filter((s) => s && s !== 'active'),
      ),
    ],
    id: p.id,
    title: p.title,
    ref: p.storage ? { libraryId, pageId: p.id, revision: p.version } : ops.ref(p.id, p.version),
    meta: p.meta,
    version: p.version,
    edges: p.edges,
    missing: p.missing,
  })
  function search(q = '') {
    const { rows } = snapshot()
    const needle = q.trim().toLowerCase()
    const identifier = /^[a-zA-Z0-9_.$:/-]+$/.test(needle) && /[A-Z][a-z]|[0-9_.$:/-]/.test(q.trim())
    const terms = identifier ? [needle] : tokenizeQuery(q)
    const scored = rows.map((p) => {
      const head = p.storage
        ? p.headlineIndex
        : [p.headlineIndex, p.title, ...p.aliases, ...p.tags].join(' ').toLowerCase()
      const text = p.bodyIndex
      const count = (value) => terms.filter((t) => value.includes(t)).length
      const headline = count(head)
      const body = count(text)
      return {
        ...summary(p),
        headline,
        body,
        excerpt: body ? snippet(p.body, terms) : p.excerpt,
        match: headline && body ? '标题和正文' : headline ? '标题或标签' : body ? '正文' : '',
      }
    })
    if (!q.trim()) return scored.map(({ headline, body, ...p }) => ({ ...p, score: 0, reason: 'direct' }))
    // Fuse independent title/tag and body rankings, then follow explicit links once.
    const rank = (key) =>
      scored
        .filter((p) => p[key] > 0)
        .sort((a, b) => b[key] - a[key])
        .map((p) => ({ id: p.id, category: 'wiki', matchedBy: key, snippet: p.excerpt }))
    const fused = fuseSeedRanks(rank('headline'), rank('body')).sort((a, b) => b.rrf - a.rrf)
    const index = new Map<string, any>(scored.map(({ headline, body, ...p }) => [p.id, p]))
    const direct = fused.map((hit) => ({
      ...index.get(hit.id),
      score: hit.rrf,
      reason: 'direct',
      channels: hit.sources,
    }))
    if (identifier)
      direct.sort(
        (a, b) => Number(b.title.toLowerCase() === needle) - Number(a.title.toLowerCase() === needle),
      )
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
  const topicService = topics(ops, snapshot, wiki.evidence, db)
  function read(id: string, version?: number, demand = true) {
    const { byId, rows } = snapshot()
    const p = byId.get(id)
    if (!p) fail(404, '页面不存在')
    if (version !== undefined && ops.isolated(id, version)) fail(403, '此版本已隔离')
    if (version !== undefined)
      return (
        (revision.get(id, version) as { id: string; body: string; version: number }) ??
        fail(404, '版本不存在')
      )
    if (p.storage) {
      files.read(id, p.version)
      if (demand) files.pump(id)
    }
    const related = relatedHits(
      { listPagesReadonly: () => rows, readPage: (key) => byId.get(key) },
      new Set(p.edges),
      p,
    )
    return {
      ...summary(p),
      targets: p.targets,
      manual: p.manual,
      timeline: p.meta.kind === 'topic' ? topicService.timeline({ id }) : undefined,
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
    files,
    topics: topicService,
    tickets: tickets(db, ops, snapshot),
    ...wiki,
    ...ops,
    libraryId,
    snapshot,
    explore: (input: Parameters<typeof explore>[1]) =>
      explore({ search, snapshot, topics: topicService }, input),
    backup: (path: string) => checkedBackup(db, path),
    read,
    save,
    search,
    close: () => {
      files.close()
      jobs.close()
      db.close()
    },
  }
}
