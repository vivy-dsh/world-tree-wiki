import { randomUUID } from 'node:crypto'
import { realpathSync, statSync } from 'node:fs'
import { isAbsolute, relative, parse } from 'node:path'
import { fail } from './library.ts'
import type { DatabaseSync } from 'node:sqlite'

function directory(path: string) {
  if (typeof path !== 'string' || !isAbsolute(path)) throw Error()
  const root = realpathSync.native(path)
  const s = statSync(root, { bigint: true })
  if (!s.isDirectory() || root === parse(root).root) throw Error()
  return { root, identity: [s.dev, s.ino, s.birthtimeNs].join(':') }
}
export function projectStore(db: DatabaseSync, tx, event) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS project_binding(single INTEGER PRIMARY KEY CHECK(single=1),id TEXT,root TEXT,identity TEXT,subject TEXT)',
  )
  const get = () =>
    db.prepare('SELECT id,root,identity,subject FROM project_binding').get() as
      | { id: string; root: string; identity: string; subject: string }
      | undefined
  function view() {
    const b = get()
    if (!b) return null
    let online = false
    try {
      online = directory(b.root).identity === b.identity
    } catch {}
    return { id: b.id, root: b.root, online }
  }
  function manage(request, subject?: string) {
    return tx(() => {
      const old = get()
      if (request?.action === 'bind') {
        if (!subject) fail(403, '无法核验 DSH 安装身份')
        if (old) fail(409, '请先撤销现有项目授权')
        let d
        try {
          d = directory(request.root)
        } catch {
          fail(400, '请选择已存在的项目目录，不能使用磁盘根目录')
        }
        const id = randomUUID()
        db.prepare('INSERT INTO project_binding VALUES(1,?,?,?,?)').run(id, d.root, d.identity, subject)
        event('owner', 'project-bind', id)
      } else if (request?.action === 'revoke' && old && old.id === request.id) {
        db.exec('DELETE FROM project_binding')
        event('owner', 'project-revoke', old.id)
      } else fail(409, '项目绑定已变更，请刷新')
      db.exec("UPDATE policy SET mode='off',epoch=epoch+1; DELETE FROM grants")
      return { project: view() }
    })
  }
  return { get, view, manage }
}

// Check the live runtime tree on every use, including queued compilation commits.
export function projectCaller(ctx, agent, binding, owner, listing = false) {
  try {
    const session = agent.session,
      h = session.header
    if (
      !binding ||
      ctx.get('agents')?.get(agent.id) !== agent ||
      session.id !== agent.id ||
      h.id !== session.id
    )
      return
    const delegated = h.origin === 'subagent'
    const root = delegated ? ctx.get('subagents')?.rootOf(agent) : agent
    if (!root || !owner(ctx, root, listing) || (delegated && root === agent)) return
    if (delegated) {
      if (ctx.get('orchestrator')?.avatars?.viewer(session)) return
      for (const e of session.snapshotEvents())
        if (e.type === 'user/message' && e.data.source?.principal !== undefined) return
    }
    for (const a of new Set([root, agent])) {
      const wd = a.ctx.get('workingDirectory')
      if (!wd || wd.host?.(a.session)) return
      for (const path of [a.session.header.cwd, wd.get(a.session)]) {
        const d = directory(path)
        if (relative(binding.root, d.root) || d.identity !== binding.identity) return
      }
    }
    return root.id
  } catch {
    return
  }
}
