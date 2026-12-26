import { projectStore } from './project.ts'
import { createHash, randomUUID } from 'node:crypto'
import { fail } from './library.ts'
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export type Actor = {
  id: string
  epoch: number
  call?: string
  valid?: () => boolean
  project?: string
  rootAgent?: string
}
export const human: Actor = { id: 'owner', epoch: 0 }
const modes = ['off', 'read', 'draft', 'auto']
const rank = { read: 1, evidence: 1, draft: 2, history: 3, commit: 3, compile: 3, revert: 3 }
type Change = {
  op: string
  pageId?: string
  slug?: string
  expected: number
  body?: string
  folder?: string
  aliases?: string[]
  target?: string
  locked?: boolean
  kind?: string
}
type Request = {
  idempotencyKey: string
  reason: string
  changes: Change[]
  readSet?: any[]
  evidence?: any[]
  operationId?: string
}
type Meta = {
  slug: string
  aliases: string[]
  folder: string
  kind: string
  locked: boolean
  target?: string
  claims?: any[]
  judgments?: any[]
  recordedAt?: string
}
const initial = (id: string): Meta => ({ slug: id, aliases: [], folder: '', kind: 'page', locked: false })
const key = (v: unknown) =>
  typeof v === 'string' && /^[-\p{L}\p{N}_. ]{1,100}$/u.test(v) && v === v.trim() && v.length
function canon(v) {
  return JSON.stringify(v, (_, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  )
}
export function changes(db, libraryId: string, { validate, snapshot, revision }, legacy: boolean) {
  const tx = <T>(fn: () => T): T => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const value = fn()
      db.exec('COMMIT')
      return value
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  tx(() => {
    db.exec(`CREATE TABLE IF NOT EXISTS attributes(id TEXT,version INTEGER,data TEXT NOT NULL,PRIMARY KEY(id,version),FOREIGN KEY(id,version) REFERENCES revisions);
 CREATE TABLE IF NOT EXISTS operations(seq INTEGER PRIMARY KEY,uid TEXT UNIQUE,actor TEXT,requestKey TEXT,signature TEXT,record TEXT,saved TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(actor,requestKey));
 CREATE TABLE IF NOT EXISTS policy(single INTEGER PRIMARY KEY,mode TEXT,epoch INTEGER);
 CREATE TABLE IF NOT EXISTS grants(actor TEXT PRIMARY KEY,mode TEXT);
 CREATE TABLE IF NOT EXISTS events(actor TEXT,action TEXT,detail TEXT,saved TEXT DEFAULT CURRENT_TIMESTAMP);`)
    db.prepare('INSERT OR IGNORE INTO policy VALUES(1,?,1)').run(legacy ? 'draft' : 'off')
    if (!db.prepare('PRAGMA user_version').get().user_version) {
      const insert = db.prepare('INSERT INTO attributes VALUES(?,?,?)')
      for (const row of db.prepare('SELECT id,version FROM revisions ORDER BY rowid').all()) {
        insert.run(row.id, row.version, JSON.stringify(initial(row.id)))
        record(
          human,
          'legacy',
          '迁移旧版修订',
          [],
          [{ id: row.id, before: row.version - 1, after: row.version }],
          undefined,
          undefined,
          'legacy',
        )
      }
      db.exec('PRAGMA user_version=1')
    }
  })
  const head = db.prepare('SELECT * FROM heads WHERE id=?')
  const attributes = db.prepare('SELECT data FROM attributes WHERE id=? AND version=?')
  function meta(id: string, v: number): Meta {
    const data = JSON.parse(attributes.get(id, v)?.data ?? JSON.stringify(initial(id)))
    if (data.claims) {
      const before = data.claims.length
      data.claims = data.claims.filter((c) => revision.files.status(c.ref.pageId) !== 'revoked')
      if (before !== data.claims.length) delete data.judgments
    }
    return data
  }
  function isolated(id, v) {
    const claims = JSON.parse(attributes.get(id, v)?.data ?? '{}').claims
    return !!claims?.length && claims.every((c) => revision.files.status(c.ref.pageId) === 'revoked')
  }
  function policy(actor = '*') {
    const p = db.prepare('SELECT mode,epoch FROM policy').get()
    return {
      mode: db.prepare('SELECT mode FROM grants WHERE actor=?').get(actor)?.mode ?? p.mode,
      epoch: p.epoch,
    }
  }
  function event(actor: string, action: string, detail: string) {
    db.prepare('INSERT INTO events(actor,action,detail) VALUES(?,?,?)').run(actor, action, detail)
  }
  const projects = projectStore(db, tx, event)
  function configure(mode: string, actor = '*') {
    if (projects.get()) fail(409, '已启用项目授权，请先撤销项目绑定')
    if (!modes.includes(mode) || typeof actor !== 'string' || !actor.trim() || actor.length > 180)
      fail(400, '授权参数无效')
    return tx(() => {
      db.exec('UPDATE policy SET epoch=epoch+1')
      if (actor === '*') {
        db.prepare('UPDATE policy SET mode=?').run(mode)
        db.exec('DELETE FROM grants')
      } else db.prepare('INSERT OR REPLACE INTO grants VALUES(?,?)').run(actor, mode)
      event('owner', 'grant', JSON.stringify({ actor, mode }))
      return policy(actor)
    })
  }
  function authorize(actor: Actor, cap: keyof typeof rank) {
    if (actor.valid && !actor.valid()) fail(403, '会话已失效')
    if (actor === human) return
    if (actor.id === 'owner' || actor.id === 'legacy' || actor.id === '*') fail(403, '无效主体')
    const p = policy(actor.id)
    const binding = projects.get()
    if (binding || actor.project) {
      if (
        binding &&
        actor.project === binding.id &&
        actor.valid &&
        actor.rootAgent &&
        actor.epoch === p.epoch
      )
        return
      fail(403, '项目授权无效')
    }
    if (actor.epoch !== p.epoch || modes.indexOf(p.mode) < rank[cap]) fail(403, '库授权不足或已经变更')
  }
  function record(
    actor: Actor,
    action: string,
    reason: string,
    evidence,
    items,
    key = randomUUID() as string,
    signature = '',
    by = actor.id,
    reverts?: string,
  ) {
    const result = {
      operationId: randomUUID(),
      libraryId,
      actor: by,
      call: actor.call,
      project: actor.project,
      rootAgent: actor.rootAgent,
      action,
      reason,
      evidence,
      items,
      reverts,
    }
    db.prepare('INSERT INTO operations(uid,actor,requestKey,signature,record) VALUES(?,?,?,?,?)').run(
      result.operationId,
      by,
      key,
      signature,
      JSON.stringify(result),
    )
    return result
  }
  function store(id, version, data) {
    db.prepare('INSERT INTO attributes VALUES(?,?,?)').run(
      id,
      version,
      JSON.stringify({ ...data, recordedAt: new Date().toISOString() }),
    )
  }
  function audit(id, version, action, restored, actor: Actor = human) {
    store(id, version, meta(id, restored ?? version - 1))
    record(
      actor,
      action,
      restored ? '恢复 v' + restored : '工作台 · ' + action,
      [],
      [{ id, before: version - 1, after: version }],
    )
  }
  function lookup(operationId: string) {
    const row = db.prepare('SELECT record FROM operations WHERE uid=?').get(operationId)
    if (!row) fail(404, '操作不存在')
    const record = JSON.parse(row.record)
    if (record.evidence?.some((r) => revision.files.status(r.pageId) === 'revoked'))
      fail(403, '来源授权已撤销')
    return record
  }
  function at(id: string, v: number) {
    if (!v) return null
    if (isolated(id, v)) fail(403, '此版本已隔离')
    const row = revision.get(id, v)
    if (!row) fail(404, '版本不存在')
    return {
      id,
      version: v,
      body: row.body,
      hash: row.hash,
      archived: row.action === 'archive',
      meta: meta(id, v),
    }
  }
  function detail(operationId: string) {
    const op = lookup(operationId)
    return {
      ...op,
      items: op.items.map((i) => ({
        ...i,
        base: at(i.id, i.before),
        written: at(i.id, i.after),
        current: at(i.id, head.get(i.id)?.version),
      })),
    }
  }
  function history() {
    return db
      .prepare('SELECT saved,record FROM operations ORDER BY seq DESC LIMIT 200')
      .all()
      .map((r) => ({ ...JSON.parse(r.record), saved: r.saved, libraryId }))
      .filter((op) => !op.evidence?.some((r) => revision.files.status(r.pageId) === 'revoked'))
  }
  function ref(id, v, chunk?: number) {
    const row = at(id, v)
    if (!row) fail(404, '版本不存在')
    const base = { libraryId, pageId: id, revision: v }
    if (chunk === undefined) return base
    const source = row.hash && db.prepare('SELECT chunks FROM originals WHERE hash=?').get(row.hash)
    const piece = revision.files.status(id)
      ? revision.files.pieces(id, v)[chunk - 1]
      : source
        ? JSON.parse(source.chunks)[chunk - 1]
        : chunk === 1
          ? { text: row.body, start: 0, end: Array.from(row.body).length }
          : null
    if (!piece || !Number.isSafeInteger(chunk)) fail(400, '片段无效')
    return {
      ...base,
      sourceId: row.hash || digest(row.body),
      sourceRevision: v,
      chunkId: chunk,
      start: piece.start,
      end: piece.end,
      digest: digest(piece.text),
    }
  }
  function resolve(r, historical = false) {
    if (!r || r.libraryId !== libraryId || !key(r.pageId) || !Number.isSafeInteger(r.revision))
      fail(400, '无效引用')
    const h = revision.files.read(r.pageId, r.revision) ?? head.get(r.pageId)
    if (!h || (!historical && (h.version !== r.revision || h.action === 'archive')))
      fail(409, 'STALE_REF · 依据已更新或撤回')
    const p = at(r.pageId, r.revision)
    if (!p) fail(404, '引用不存在')
    if (r.chunkId !== undefined) {
      const expected = ref(p.id, p.version, r.chunkId)
      for (const k of Object.keys(expected))
        if (expected[k] !== r[k]) fail(409, 'STALE_REF · 原文位置不匹配')
      const chunks = revision.files.status(p.id)
        ? revision.files.pieces(p.id, p.version)
        : p.hash
          ? JSON.parse(db.prepare('SELECT chunks FROM originals WHERE hash=?').get(p.hash).chunks)
          : [{ text: p.body }]
      return { ref: r, text: chunks[r.chunkId - 1].text, historical }
    }
    return { ...p, historical }
  }
  function validateNames() {
    const map = new Map<string, string>()
    for (const h of db.prepare("SELECT id,version FROM heads WHERE action!='archive'").all()) {
      const m = meta(h.id, h.version)
      for (const name of [h.id, m.slug, ...m.aliases]) {
        const other = map.get(name)
        if (other && other !== h.id) fail(409, '名称或别名冲突 · ' + name)
        map.set(name, h.id)
      }
      if (m.target) {
        const t = head.get(m.target)
        if (!t || t.action === 'archive' || meta(t.id, t.version).target) fail(409, '无效或循环重定向')
      }
    }
  }
  function persist(id, v, body, action, hash, data) {
    validate({ id, body, version: v })
    db.prepare('INSERT INTO revisions(id,version,body) VALUES(?,?,?)').run(id, v + 1, body)
    db.prepare('INSERT INTO publications(id,version,action,hash) VALUES(?,?,?,?)').run(
      id,
      v + 1,
      action,
      hash ?? null,
    )
    store(id, v + 1, data)
    return { id, before: v, after: v + 1 }
  }
  function apply(
    request: Request,
    actor: Actor = human,
    internal?: { metadata?: Map<string, any>; finish?: (r: any) => void; guard?: () => void },
  ) {
    const reverting = !!request.operationId
    const permission = reverting ? 'revert' : 'commit'
    authorize(actor, permission)
    const { idempotencyKey: k, reason, operationId } = request
    if (
      typeof k !== 'string' ||
      !k.trim() ||
      k.length > 200 ||
      typeof reason !== 'string' ||
      !reason.trim() ||
      reason.length > 1024
    )
      fail(400, '需要操作依据与幂等键')
    const signature = digest(canon(request))
    return tx(() => {
      authorize(actor, permission)
      internal?.guard?.()
      const receipt = db
        .prepare('SELECT * FROM operations WHERE actor=? AND requestKey=?')
        .get(actor.id, k)
      if (receipt) {
        if (receipt.signature !== signature) fail(409, 'KEY_REUSED')
        return lookup(JSON.parse(receipt.record).operationId)
      }
      const refs = request.evidence ?? []
      for (const r of [...(request.readSet ?? []), ...refs]) resolve({ libraryId, ...r })
      const op = reverting ? lookup(operationId) : null
      const list: Change[] = op
        ? op.items.map((i) => ({ op: 'inverse', pageId: i.id, expected: i.after }))
        : request.changes
      if (!Array.isArray(list) || !list.length || list.length > 100) fail(400, '每批 1–100 页')
      if (
        actor.id !== 'owner' &&
        !op &&
        !internal &&
        !refs.length &&
        list.some((x) => ['create', 'update', 'merge'].includes(x.op))
      )
        fail(400, '事实变更需要来源引用')
      if (!op)
        for (const c of list)
          if (
            c.op === 'merge' &&
            !list.some((t) => t.pageId === c.target && t.op === 'update' && t.body?.trim())
          )
            fail(400, '合并必须在同批提交目标页正文和预期版本')
      const ids = new Set<string>()
      const previous = snapshot()
      const changes = list.map((c, i) => {
        const id = c.op === 'create' ? c.slug : c.pageId
        if (!key(id) || ids.has(id) || !Number.isSafeInteger(c.expected))
          fail(400, '页面标识重复或版本无效')
        ids.add(id)
        const h = head.get(id)
        if (h && isolated(id, h.version)) fail(403, '页面已隔离')
        if ((h?.version ?? 0) !== c.expected || (c.op === 'create' && h) || (!h && c.op !== 'create'))
          fail(409, op ? 'REVERT_CONFLICT' : 'VERSION_CONFLICT')
        if (!op && h?.action === 'archive' && c.op !== 'unarchive') fail(409, '请先恢复归档')
        let data = meta(id, c.expected),
          body = h?.body,
          hash = h?.hash,
          action = c.op
        if (data.locked && (actor.id !== 'owner' || internal)) fail(409, '人工锁定')
        if (op) {
          const before = at(id, op.items[i].before)
          action = !before || before.archived ? 'archive' : 'revert'
          if (before) {
            data = before.meta
            body = before.body
            hash = before.hash
          }
        } else {
          if (
            !['create', 'update', 'rename', 'archive', 'unarchive', 'merge', 'metadata', 'link'].includes(
              c.op,
            )
          )
            fail(400, '未知操作')
          if (c.op === 'create' || c.op === 'update') body = c.body
          if (c.op === 'rename') {
            if (!key(c.slug)) fail(400, '无效名称')
            data.aliases = [...new Set([...data.aliases, data.slug])]
            data.slug = c.slug
          }
          if (c.op === 'merge' || c.op === 'link') {
            if (!key(c.target) || c.target === id) fail(400, '无效目标')
            body = c.op === 'merge' ? '参见 [[' + c.target + ']]' : body + '\n\n[[' + c.target + ']]'
            if (c.op === 'merge') data.target = c.target
          }
          if (c.folder !== undefined) {
            if (typeof c.folder !== 'string' || c.folder.length > 120) fail(400, '无效目录')
            data.folder = c.folder
          }
          if (c.aliases !== undefined) {
            if (!Array.isArray(c.aliases) || !c.aliases.every(key)) fail(400, '无效别名')
            data.aliases = [...new Set([...data.aliases, ...c.aliases])]
          }
          if (c.locked !== undefined) {
            if (actor.id !== 'owner' || typeof c.locked !== 'boolean') fail(403, '仅所有者可锁定')
            data.locked = c.locked
          }
          if (c.kind !== undefined) {
            if (typeof c.kind !== 'string' || !key(c.kind)) fail(400, '无效类型')
            if (c.kind !== data.kind && (c.kind === 'topic' || data.kind === 'topic'))
              fail(409, '主题类型只能由带证据的主题操作创建')
            data.kind = c.kind
          }
          if (internal?.metadata?.has(id)) data = { ...data, ...internal.metadata.get(id) }
        }
        return { id, v: c.expected, body, hash, action, data }
      })
      // Inverse operations append new revisions. Rebind only citations to the
      // exact source revision restored in this same transaction.
      if (op)
        for (const c of changes)
          for (const fact of c.data.claims ?? []) {
            const s = changes.find((x) => x.id === fact.ref.pageId)
            if (
              s &&
              s.action !== 'archive' &&
              op.items.find((x) => x.id === s.id)?.before === fact.ref.revision
            ) {
              fact.ref = { ...fact.ref, revision: s.v + 1, sourceRevision: s.v + 1 }
            }
          }
      const items = changes.map((c) => persist(c.id, c.v, c.body, c.action, c.hash, c.data))
      validateNames()
      const after = snapshot()
      // A forward link may have been unresolved before its target was first created.
      // Require proof from the audit sequence that its current revision predates the target.
      function restoringForwardLink(page, target: string) {
        if (
          !page.missing.includes(target) ||
          !op.items.some((item) => item.id === target && item.before === 0)
        )
          return false
        return !!db
          .prepare(
            `SELECT 1 FROM operations o, json_each(o.record,'$.items') i
          WHERE o.seq < (SELECT seq FROM operations WHERE uid=?)
            AND json_extract(i.value,'$.id')=? AND json_extract(i.value,'$.after')=? LIMIT 1`,
          )
          .get(op.operationId, page.id, page.version)
      }
      for (const c of changes) {
        const page = after.byId.get(c.id)
        if (page && page.missing.some((m) => !previous.byId.get(c.id)?.missing.includes(m)) && !op)
          fail(409, '新增链接无法解析 · ' + c.id)
        if (
          op &&
          after.rows.some(
            (p) =>
              !ids.has(p.id) &&
              previous.byId.get(p.id)?.edges.includes(c.id) &&
              !p.edges.includes(c.id) &&
              !restoringForwardLink(p, c.id),
          )
        )
          fail(409, 'REVERT_CONFLICT · 已有新依赖')
      }
      const result = record(
        actor,
        op ? 'revert' : internal ? 'compile' : 'apply',
        reason,
        refs,
        items,
        k,
        signature,
        actor.id,
        operationId,
      )
      internal?.finish?.(result)
      return result
    })
  }
  return {
    tx,
    audit,
    meta,
    apply,
    history,
    detail,
    ref,
    isolated,
    files: revision.files,
    resolve,
    policy,
    configure,
    event,
    authorize,
    validateNames,
    projects,
    settings: () => ({
      project: projects.view(),
      ...policy(),
      grants: db.prepare('SELECT * FROM grants').all(),
      events: db.prepare('SELECT * FROM events ORDER BY rowid DESC LIMIT 50').all(),
    }),
  }
}
