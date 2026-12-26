import { fail } from './library.ts'
import { randomUUID } from 'node:crypto'
export function tickets(db, ops, snapshot) {
  db.exec(`CREATE TABLE IF NOT EXISTS ticket_link(project TEXT,root TEXT,ticket TEXT,version INTEGER,status TEXT,cycle INTEGER,PRIMARY KEY(project,root));
 CREATE TABLE IF NOT EXISTS ticket_log(project TEXT,ticket TEXT,cycle INTEGER,key TEXT,kind TEXT,data TEXT,saved TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(project,ticket,cycle,key))`)
  const active = () => ops.projects.view()
  const links = (project) => db.prepare('SELECT * FROM ticket_link WHERE project=?').all(project)
  const get = (project, root) =>
    db.prepare('SELECT * FROM ticket_link WHERE project=? AND root=?').get(project, root)
  const closed = (s) => ['done', 'dismissed'].includes(s)
  function valid(link) {
    if (!link || active()?.id !== link.project || !active().online) return false
    const current = get(link.project, link.root)
    return current?.ticket === link.ticket && current.cycle === link.cycle && !closed(current.status)
  }
  function log(link, key, kind, data) {
    db.prepare(
      'INSERT OR IGNORE INTO ticket_log(project,ticket,cycle,key,kind,data) VALUES(?,?,?,?,?,?)',
    ).run(link.project, link.ticket, link.cycle, key, kind, JSON.stringify(data))
  }
  async function sync(host, root) {
    const b = active()
    if (!b?.online || !root) return
    const before = get(b.id, root)
    if (!before) return
    if (!host) fail(503, '未连接 DIVA 工单')
    const result = await host.get(before.ticket)
    const item = result?.item
    if (
      !item ||
      item.domain !== 'work' ||
      item.id !== before.ticket ||
      !Number.isSafeInteger(item.version)
    )
      fail(409, '工单已移除或不可访问')
    const old = get(b.id, root)
    if (!old || old.ticket !== before.ticket || active()?.id !== b.id || item.version < old.version)
      fail(409, '绑定或工单版本已变化')
    if (item.version !== old.version) {
      const reopen = closed(old.status) && !closed(item.status)
      db.prepare(
        'UPDATE ticket_link SET version=?,status=?,cycle=cycle+? WHERE project=? AND root=?',
      ).run(item.version, item.status, +reopen, b.id, root)
      const now = get(b.id, root)
      if (old.status !== item.status)
        log(now, 'state:' + item.version, 'state', { status: item.status, reopen })
    }
    return get(b.id, root)
  }
  async function manage(host, body) {
    const b = active()
    if (!b?.online || body.project !== b.id) fail(403, '需要在线项目')
    const { root, ticket } = body
    if (
      typeof root !== 'string' ||
      !root.trim() ||
      root.length > 256 ||
      !/^todo_[a-z0-9_-]+$/i.test(ticket)
    )
      fail(400, '请输入主会话 ID 和工单 ID')
    const old = get(b.id, root)
    if (body.action === 'link') {
      if (old) fail(409, '请先解除原有关联')
      if (!host) fail(503, '未连接 DIVA 工单')
      const { item } = await host.get(ticket)
      if (!item || item.domain !== 'work' || item.id !== ticket || !Number.isSafeInteger(item.version))
        fail(404, '找不到工作域工单')
      if (active()?.id !== b.id || get(b.id, root) || links(b.id).some((l) => l.ticket === ticket))
        fail(409, '项目已变更或工单已关联')
      const last = db
        .prepare('SELECT max(cycle) AS n FROM ticket_log WHERE project=? AND ticket=?')
        .get(b.id, ticket)
      db.prepare('INSERT INTO ticket_link VALUES(?,?,?,?,?,?)').run(
        b.id,
        root,
        ticket,
        item.version,
        item.status,
        (last.n ?? 0) + 1,
      )
      log(get(b.id, root), 'link', 'state', { status: item.status })
    } else {
      if (old?.ticket !== ticket || old.cycle !== body.cycle) fail(409, '关联已变更')
      if (body.action === 'unlink')
        db.prepare('DELETE FROM ticket_link WHERE project=? AND root=?').run(b.id, root)
      else if (body.action === 'feedback') {
        const link = await sync(host, root)
        if (
          !valid(link) ||
          link.cycle !== old.cycle ||
          link.ticket !== ticket ||
          !['known', 'ignore', 'wrong'].includes(body.value)
        )
          fail(409, '反馈已过期')
        if (!candidates(link).some((p) => p.id === body.id && p.revision === body.revision))
          fail(409, '线索已变化')
        log(link, randomUUID(), 'feedback', { id: body.id, revision: body.revision, value: body.value })
      } else fail(400, '未知工单操作')
    }
    ops.event('owner', 'ticket-' + body.action, ticket)
    return { ok: true }
  }
  const records = (link) =>
    db
      .prepare(
        'SELECT kind,data,saved FROM ticket_log WHERE project=? AND ticket=? AND cycle=? ORDER BY rowid',
      )
      .all(link.project, link.ticket, link.cycle)
      .map((r) => ({ ...JSON.parse(r.data), kind: r.kind, saved: r.saved }))
  function candidates(link) {
    const seen = new Map(),
      { byId } = snapshot()
    for (const e of records(link)) {
      if (e.kind === 'suggest')
        for (const hit of e.pages) {
          const p = byId.get(hit.id)
          if (p && p.version === hit.revision && !p.stale)
            seen.set(hit.id, { ...hit, title: p.title, feedback: seen.get(hit.id)?.feedback })
        }
      if (e.kind === 'feedback' && seen.get(e.id)?.revision === e.revision)
        seen.get(e.id).feedback = e.value
    }
    return [...seen.values()]
  }
  function record(link, key, kind, data) {
    if (valid(link)) {
      if (
        kind === 'compile' &&
        db.prepare('SELECT 1 FROM ticket_log WHERE project=? AND key=?').get(link.project, key)
      )
        return
      log(link, key, kind, data)
    }
  }
  function ignored(link) {
    return valid(link)
      ? candidates(link)
          .filter((h) => h.feedback)
          .map((h) => h.id)
      : []
  }
  async function view(host) {
    const b = active()
    if (!b?.online || !host) return null
    const items = []
    for (const old of links(b.id)) {
      let link
      try {
        link = await sync(host, old.root)
      } catch {}
      if (!link) {
        items.push({ ...old, offline: true })
        continue
      }
      const cycles = db
        .prepare('SELECT DISTINCT cycle FROM ticket_log WHERE project=? AND ticket=? ORDER BY cycle DESC')
        .all(b.id, link.ticket)
        .map(({ cycle }) => {
          const rows = records({ ...link, cycle }),
            usage = rows.filter((r) => r.kind === 'usage')
          const compilers = rows
            .filter((r) => r.kind === 'compile')
            .map((r) => db.prepare('SELECT data FROM jobs WHERE id=?').get(r.id))
            .filter(Boolean)
            .map((r) => JSON.parse(r.data))
          return {
            cycle,
            compilation: compilers.reduce((n, j) => n + j.input + j.output, 0),
            estimated: compilers.some((j) => j.estimated),
            status: rows.filter((r) => r.kind === 'state').at(-1)?.status,
            input: usage.reduce((n, r) => n + r.input, 0),
            output: usage.reduce((n, r) => n + r.output, 0),
            missing: usage.filter((r) => r.missing).length,
            calls: usage.length,
          }
        })
      items.push({ ...link, cycles, pages: candidates(link), open: valid(link) })
    }
    return active()?.id === b.id ? { project: b.id, items } : null
  }
  return { sync, manage, view, valid, record, ignored }
}
