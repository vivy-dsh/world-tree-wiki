import { randomUUID, createHash } from 'node:crypto'
import { passages } from './kernel.ts'
import { fail, type PageInput } from './library.ts'

const identity = (p) => ({ id: p.id, names: [p.title, ...p.aliases] })
const digest = (text) => createHash('sha256').update(text).digest('hex')
export function lifecycle(db, { snapshot, parse, revision, insert, validate, getOps }) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS originals(hash TEXT PRIMARY KEY, raw TEXT NOT NULL, chunks TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS bundles(hash TEXT PRIMARY KEY REFERENCES originals ON DELETE CASCADE, sources TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS publications(id TEXT, version INTEGER, action TEXT NOT NULL, hash TEXT REFERENCES originals, restored INTEGER, receipt TEXT UNIQUE, PRIMARY KEY(id,version), FOREIGN KEY(id,version) REFERENCES revisions);
 CREATE TABLE IF NOT EXISTS drafts(token TEXT PRIMARY KEY,id TEXT UNIQUE,base INTEGER,body TEXT,hash TEXT REFERENCES originals,report TEXT,saved TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE VIEW IF NOT EXISTS heads AS SELECT r.*,p.hash,coalesce(p.action,'save') action FROM revisions r LEFT JOIN publications p USING(id,version) WHERE (r.id,r.version) IN (SELECT id,max(version) FROM revisions GROUP BY id);
`)
  const head = db.prepare('SELECT * FROM heads WHERE id=?')
  const draft = db.prepare('SELECT * FROM drafts WHERE token=?')
  function tx<T>(fn: () => T): T {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  function check(id: string, version: number) {
    const current = head.get(id)
    if (current && getOps().isolated(id, current.version)) fail(403, '页面已隔离')
    if ((current?.version ?? 0) !== version) fail(409, '页面版本已改变，请保留草稿并重新核对')
    return current
  }
  function commit(id, version, body, action, hash = null, restored = null, receipt = null) {
    insert.run(id, version + 1, body)
    db.prepare('INSERT INTO publications VALUES(?,?,?,?,?,?)').run(
      id,
      version + 1,
      action,
      hash,
      restored,
      receipt,
    )
    getOps().audit(id, version + 1, action, restored)
    getOps().validateNames()
    return { id, version: version + 1 }
  }
  function write({ id, version, body, restore }: PageInput) {
    return tx(() => {
      const current = check(id, version)
      if (current?.action === 'archive') fail(409, '请先从归档恢复页面')
      if (restore !== undefined) {
        if (Number.isSafeInteger(restore) && getOps().isolated(id, restore)) fail(403, '版本已隔离')
        const old = Number.isSafeInteger(restore) && revision.get(id, restore)
        if (!old || old.action === 'archive') fail(400, '无效的恢复版本')
        return commit(id, version, old.body, 'restore', old.hash, restore)
      }
      return commit(id, version, body, 'save', current?.hash)
    })
  }
  async function stage(
    input: PageInput & { raw?: string; token?: string; append?: boolean },
    actor?: import('./changes.ts').Actor,
  ) {
    const { id, version, body, token } = input
    validate(input)
    const prior = typeof token === 'string' && draft.get(token)
    if (token !== undefined && prior?.id !== id) fail(409, '草稿已变化')
    const current = check(id, version)
    if (current?.action === 'archive') fail(409, '请先恢复页面')
    const inherited = prior?.hash ?? current?.hash
    const previous =
      inherited &&
      db
        .prepare('SELECT raw,chunks,sources FROM originals LEFT JOIN bundles USING(hash) WHERE hash=?')
        .get(inherited)
    const append = input.append === true
    if (append && (!current || prior || typeof input.raw !== 'string')) fail(400, '需要原页面和新来源')
    const raw = input.raw ?? previous?.raw ?? body
    if (prior && input.raw !== undefined && digest(raw) !== prior.hash)
      fail(409, '更换来源前请先处理已有草稿')
    validate({ id, version, body: raw })
    const preserved = previous && input.raw === undefined
    const sources = append
      ? previous?.sources
        ? JSON.parse(previous.sources)
        : [previous?.raw ?? current.body]
      : []
    if (sources.includes(raw)) fail(409, '这份原文已在页面中')
    const combined = append ? [...sources, raw].join('\n\n---\n\n') : raw
    if (Buffer.byteLength(combined) > 262144) fail(413, '来源合计超过 256 KiB')
    const hash = preserved
      ? inherited
      : append
        ? 'bundle:' + digest(JSON.stringify([...sources, raw]))
        : digest(raw)
    const target = identity({ ...parse(id, body), id })
    const candidates = snapshot()
      .rows.filter((p) => p.id !== id)
      .map(identity)
    const parts = await passages(raw, '', false, { target, candidates })
    if (!parts.passages.length)
      parts.passages.push({ header: '', text: raw, start: 0, end: Array.from(raw).length })
    if (preserved) parts.passages = JSON.parse(previous.chunks)
    if (append) {
      const existing = previous
        ? JSON.parse(previous.chunks)
        : [{ text: current.body, start: 0, end: Array.from(current.body).length }]
      parts.passages = [
        ...existing.map((c) => ({ source: 1, ...c })),
        ...parts.passages.map((c) => ({ ...c, source: sources.length + 1 })),
      ]
    }
    const quality = await passages(body, '', true)
    const report = { matches: parts.matches ?? {}, quality, count: parts.passages.length }
    return tx(() => {
      if (actor) getOps().authorize(actor, 'draft')
      check(id, version)
      const pending = db.prepare('SELECT * FROM drafts WHERE id=?').get(id)
      if (pending?.token !== token) {
        if (!token && pending.hash === hash && pending.body === body && pending.base === version)
          return { ...pending, report: JSON.parse(pending.report) }
        fail(409, '已有草稿或草稿已变化，请从维护面板继续')
      }
      const duplicate = db
        .prepare("SELECT id FROM heads WHERE action!='archive' AND id<>? AND (hash=? OR body=?)")
        .get(id, hash, combined)
      if (duplicate) fail(409, '相同原文已发布至 ' + duplicate.id)
      if (!pending && current?.hash === hash && current.body === body) fail(409, '该版本已发布')
      const next = randomUUID()
      db.prepare('INSERT OR IGNORE INTO originals VALUES(?,?,?)').run(
        hash,
        combined,
        JSON.stringify(parts.passages),
      )
      if (append)
        db.prepare('INSERT OR IGNORE INTO bundles VALUES(?,?)').run(
          hash,
          JSON.stringify([...sources, raw]),
        )
      db.prepare('INSERT OR REPLACE INTO drafts(token,id,base,body,hash,report) VALUES(?,?,?,?,?,?)').run(
        next,
        id,
        version,
        body,
        hash,
        JSON.stringify(report),
      )
      getOps().event(actor?.id ?? 'owner', 'draft', id)
      return { id, base: version, token: next, report }
    })
  }
  function transition({
    action,
    id,
    version,
    token,
  }: {
    action: 'publish' | 'discard' | 'archive' | 'unarchive'
    id?: string
    version?: number
    token?: string
  }) {
    return tx(() => {
      if (action === 'archive' || action === 'unarchive') {
        if (typeof id !== 'string' || !Number.isSafeInteger(version)) fail(400, '缺少页面或版本')
        const p = check(id, version)
        if (!p || (p.action === 'archive') !== (action === 'unarchive')) fail(409, '页面状态不匹配')
        return commit(id, version, p.body, action, p.hash)
      }
      if (typeof token !== 'string' || !['publish', 'discard'].includes(action)) fail(400, '未知操作')
      const d = draft.get(token)
      if (!d) {
        const receipt = db.prepare('SELECT id,version FROM publications WHERE receipt=?').get(token)
        if (action === 'publish' && receipt) return receipt
        fail(409, '草稿已变化')
      }
      db.prepare('DELETE FROM drafts WHERE token=?').run(token)
      if (action === 'discard') {
        db.prepare(
          'DELETE FROM originals WHERE hash=? AND NOT EXISTS(SELECT 1 FROM publications WHERE hash=?) AND NOT EXISTS(SELECT 1 FROM drafts WHERE hash=?)',
        ).run(d.hash, d.hash, d.hash)
        return { id: d.id }
      }
      const current = check(d.id, d.base)
      if (
        current?.action === 'archive' ||
        db.prepare("SELECT id FROM heads WHERE action!='archive' AND id<>? AND hash=?").get(d.id, d.hash)
      )
        fail(409, '原文已发布或页面已归档')
      return commit(d.id, d.base, d.body, 'publish', d.hash, null, token)
    })
  }
  function maintenance() {
    const { rows } = snapshot()
    const issues = rows.flatMap((p) =>
      [...new Set(p.missing)].map((target) => ({ id: p.id, issue: '待补或歧义链接 · ' + target })),
    )
    for (const p of rows)
      if (p.stale) issues.push({ id: p.id, issue: '来源已变更，已隔离 ' + p.stale + ' 条知识' })
    const linked = new Set(rows.flatMap((p) => p.edges))
    for (const p of rows)
      if (!linked.has(p.id) && !p.edges.length) issues.push({ id: p.id, issue: '孤立页面' })
    return {
      issues,
      drafts: db
        .prepare('SELECT token,id,base,saved,report FROM drafts ORDER BY rowid DESC')
        .all()
        .map((d) => ({ ...d, report: JSON.parse(d.report), current: head.get(d.id)?.version ?? 0 })),
      archived: db.prepare("SELECT id,version FROM heads WHERE action='archive'").all(),
    }
  }
  function evidence(q: string, id?: string | null) {
    const hits = []
    for (const p of snapshot().rows.filter((x) => x.storage && (!id || x.id === id))) {
      for (const [i, c] of revision.files.pieces(p.id, p.version).entries()) {
        if (c.text.toLowerCase().includes(q.toLowerCase()))
          hits.push({
            ref: getOps().ref(p.id, p.version, i + 1),
            id: p.id,
            version: p.version,
            hash: p.contentHash,
            chunk: i + 1,
            ...c,
          })
        if (hits.length === 50) return hits
      }
    }
    for (const p of db
      .prepare(
        "SELECT h.id,h.version,h.hash,h.body,o.chunks FROM heads h LEFT JOIN originals o USING(hash) WHERE h.action!='archive' AND (? IS NULL OR id=?) ORDER BY h.saved DESC",
      )
      .iterate(id ?? null, id ?? null)) {
      if (getOps().isolated(p.id, p.version)) continue
      const chunks = p.chunks ? JSON.parse(p.chunks) : [{ text: p.body }]
      for (const [i, c] of chunks.entries()) {
        if (c.text.toLowerCase().includes(q.toLowerCase()))
          hits.push({
            ref: getOps().ref(p.id, p.version, i + 1),
            id: p.id,
            version: p.version,
            hash: p.hash,
            chunk: i + 1,
            ...c,
          })
        if (hits.length === 50) return hits
      }
    }
    return hits
  }
  function getDraft(token) {
    if (typeof token !== 'string') fail(400, '缺少草稿标识')
    const row = draft.get(token) ?? fail(404, '草稿不存在')
    const source = db.prepare('SELECT raw,chunks FROM originals WHERE hash=?').get(row.hash)
    return {
      ...row,
      raw: source.raw,
      chunks: JSON.parse(source.chunks),
      existing:
        db.prepare("SELECT body FROM heads WHERE id=? AND action!='archive'").get(row.id)?.body ?? '',
      report: JSON.parse(row.report),
      current: head.get(row.id)?.version ?? 0,
    }
  }
  function original(id: string, v: number) {
    const row = db
      .prepare(
        'SELECT raw,hash,chunks,sources FROM publications JOIN originals USING(hash) LEFT JOIN bundles USING(hash) WHERE id=? AND version=?',
      )
      .get(id, v)
    if (!row) fail(404, '该版本没有独立原文')
    return {
      ...row,
      sources: row.sources ? JSON.parse(row.sources) : [row.raw],
      chunks: JSON.parse(row.chunks),
    }
  }
  return { stage, transition, maintenance, evidence, getDraft, write, original }
}
