import fs from 'node:fs'
import { dirname, join, relative, resolve, isAbsolute, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import { vaultFiles } from './vault/wiki/files.mjs'
import { openHistory } from './vault/wiki/history.mjs'
import { fail } from './library.ts'
import { split } from './split.ts'
import { parsePage } from '../vendor/wiki/parse.ts'

type Entry = {
  id: string
  path: string
  rev: string
  version: number
  inode: string
  missing?: boolean
  queued?: number
}
type Mount = {
  id: string
  root: string
  identity: string
  workspace: string
  access: string
  strategy: string
  epoch?: number
  state: string
  entries: Entry[]
}
function identity(path: string) {
  const s = fs.statSync(path, { bigint: true })
  return [s.dev, s.ino, s.birthtimeNs].join(':')
}
function contains(a, b) {
  const r = relative(a, b)
  return !isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep)
}

export function markdown(db, file: string) {
  db.exec('CREATE TABLE IF NOT EXISTS mounts(id TEXT PRIMARY KEY,data TEXT NOT NULL)')
  const home = resolve(process.env.DSH_HOME || dirname(file))
  const workspace = resolve(process.env.DIVA_SUBJECT_CWD || process.cwd())
  const mounts: Mount[] = db
    .prepare('SELECT data FROM mounts')
    .all()
    .map((r) => JSON.parse(r.data))
  const save = (m: Mount) =>
    db.prepare('INSERT OR REPLACE INTO mounts VALUES(?,?)').run(m.id, JSON.stringify(m))
  const live = new Map<string, any>(),
    locations = new Map<string, { m: Mount; e: Entry }>()
  const watchers = new Map<string, fs.FSWatcher>()
  const journals = new Map<string, ReturnType<typeof openHistory>>()
  const offline = new Set<string>()
  let pending: NodeJS.Timeout,
    disposed = false
  function root(m: Mount) {
    if (m.state !== 'active' || m.workspace !== workspace || identity(m.root) !== m.identity)
      fail(403, '目录授权或位置已变化')
    return vaultFiles(m.root, home)
  }
  function history(m: Mount) {
    const v = root(m)
    if (!journals.has(m.id))
      journals.set(
        m.id,
        openHistory({
          dir: join(file + '.history', m.id),
          resolveFile: (p) => v.resolveFile(p, true),
          guard: () => {
            root(m)
            return m.access === 'write'
          },
        }),
      )
    return journals.get(m.id)!
  }
  function forget(m) {
    watchers.get(m.id)?.close()
    watchers.delete(m.id)
    journals.get(m.id)?.close()
    journals.delete(m.id)
    for (const e of m.entries) live.delete(e.id)
  }
  function refresh(m: Mount) {
    if (disposed || m.state !== 'active') return
    const before = JSON.stringify(m)
    try {
      const v = root(m)
      if (!watchers.has(m.id)) {
        const watcher = fs.watch(m.root, { recursive: true, persistent: false }, () => {
          clearTimeout(pending)
          pending = setTimeout(sync, 300)
          pending.unref()
        })
        watcher.on('error', () => {
          watcher.close()
          watchers.delete(m.id)
          offline.add(m.id)
        })
        watchers.set(m.id, watcher)
      }
      if (m.access === 'write') history(m)
      const paths = new Set<string>(v.walk()),
        seen = new Set<string>()
      const byPath = new Map(m.entries.map((e) => [e.path, e]))
      const movedById = new Map<string, Entry[]>()
      for (const old of m.entries)
        if (!paths.has(old.path)) movedById.set(old.inode, [...(movedById.get(old.inode) ?? []), old])
      for (const path of paths) {
        try {
          const f = v.resolveFile(path)
          const s = fs.statSync(f, { bigint: true })
          if (s.size > 262144n || s.nlink !== 1n) continue
          const inode = [s.dev, s.ino, s.birthtimeNs].join(':')
          const stamp = [inode, s.size, s.ctimeNs, s.mtimeNs].join(':')
          const cached = live.get(byPath.get(path)?.id)
          const { text, rev } =
            cached?.stamp === stamp ? { text: cached.body, rev: cached.contentHash } : v.readFile(path)
          const parsed = cached?.contentHash === rev ? cached.parsed : parsePage(path, text)
          let e = byPath.get(path)
          if (!e) {
            const moved = movedById.get(inode) ?? []
            if (moved.length === 1) e = moved[0]
            else {
              e = { id: 'md-' + randomUUID(), version: 0, path, inode, rev: '' }
              m.entries.push(e)
            }
          }
          if (e.rev !== rev || e.missing) {
            e.version++
            e.rev = rev
            e.missing = false
          }
          e.path = path
          e.inode = inode
          seen.add(e.id)
          locations.set(e.id, { m, e })
          live.set(e.id, {
            id: e.id,
            version: e.version,
            body: text,
            hash: null,
            parsed,
            stamp,
            storage: 'markdown',
            mountId: m.id,
            path,
            access: m.access,
            contentHash: rev,
            strategy: m.strategy,
          })
        } catch {
          /* Ineligible or concurrently replaced file. Remove its previous hit below. */
        }
      }
      for (const e of m.entries)
        if (!seen.has(e.id)) {
          e.missing = true
          live.delete(e.id)
        }
      offline.delete(m.id)
      if (before !== JSON.stringify(m)) save(m)
    } catch {
      forget(m)
      offline.add(m.id)
    }
  }
  function sync() {
    for (const m of mounts) refresh(m)
    pump()
  }
  function read(id: string, v?: number) {
    const loc = locations.get(id)
    if (!loc) return null
    const { m, e } = loc
    try {
      const data = root(m).readFile(e.path)
      if (data.rev === e.rev && live.has(id) && (v === undefined || e.version === v)) return live.get(id)
    } catch {}
    fail(409, 'STALE_REF · Markdown 版本或授权已变化')
  }
  function status(id: string) {
    const m = locations.get(id)?.m
    return m
      ? m.workspace !== workspace
        ? 'revoked'
        : m.state === 'active' && offline.has(m.id)
          ? 'offline'
          : m.state
      : null
  }
  function rows() {
    for (const m of mounts) if (m.state === 'active') refresh(m)
    return [...live.values()]
  }
  function list() {
    return mounts.map((m) => ({
      id: m.id,
      root: m.root,
      access: m.access,
      strategy: m.strategy,
      state: offline.has(m.id) && m.state === 'active' ? 'offline' : m.state,
      count: m.entries.filter((e) => live.has(e.id)).length,
    }))
  }
  function manage(a) {
    if (!a || typeof a !== 'object') fail(400, '需要目录设置')
    if (a.action === 'sync') {
      sync()
      return list()
    }
    if (a.action === 'bind') {
      if (typeof a.root !== 'string' || !isAbsolute(a.root) || file === ':memory:' || !a.root.trim())
        fail(400, '请指定绝对目录和持久知识库')
      let path: string
      try {
        path = vaultFiles(a.root, home).base
      } catch {
        fail(403, '目录不可用，请检查路径、隐藏属性和软链接')
      }
      if (
        path === dirname(path) ||
        contains(path, home) ||
        (process.env.DSH_HOME && contains(home, path)) ||
        contains(path, resolve(file)) ||
        contains(resolve(file + '.history'), path) ||
        mounts.some((m) => m.state === 'active' && (contains(m.root, path) || contains(path, m.root)))
      )
        fail(403, '系统目录、数据目录和重叠目录不可挂载')
      const m: Mount = {
        id: randomUUID(),
        root: path,
        identity: identity(path),
        workspace,
        access: 'read',
        strategy: 'demand',
        state: 'active',
        entries: [],
      }
      save(m)
      mounts.push(m)
      refresh(m)
    } else {
      const m = mounts.find((x) => x.id === a.id)
      if (!m || m.workspace !== workspace) fail(404, '未知目录')
      if (a.action === 'policy' && m.state === 'active') {
        if (!['read', 'write'].includes(a.access) || !['manual', 'demand', 'auto'].includes(a.strategy))
          fail(400, '无效的目录策略')
        root(m)
        if (m.strategy !== a.strategy) {
          m.epoch = (m.epoch ?? 0) + 1
          for (const e of m.entries) requested.delete(e.id)
        }
        m.access = a.access
        m.strategy = a.strategy
      } else if (a.action === 'revoke' || (a.action === 'detach' && m.state === 'active')) {
        for (const e of m.entries) {
          requested.delete(e.id)
          if (a.action === 'revoke') e.version++
          e.queued = undefined
        }
        m.epoch = (m.epoch ?? 0) + 1
        if (a.action === 'revoke') {
          const clean = db.prepare(
            'DELETE FROM steps WHERE hash IN(SELECT hash FROM step_sources WHERE source=?)',
          )
          for (const e of m.entries) clean.run(e.id)
        }
        m.state = a.action === 'detach' ? 'detached' : 'revoked'
        m.access = 'read'
        forget(m)
      } else if (a.action === 'reconnect' && identity(m.root) === m.identity) {
        if (
          mounts.some(
            (other) =>
              other !== m &&
              other.state === 'active' &&
              (contains(other.root, m.root) || contains(m.root, other.root)),
          )
        )
          fail(409, '请先解绑重叠目录')
        m.state = 'active'
        m.access = 'read'
        m.strategy = 'demand'
      } else fail(409, '目录状态或身份不匹配')
      save(m)
      refresh(m)
      pump()
    }
    return list()
  }

  function mutate(a, actor = 'owner') {
    const m = mounts.find((x) => x.id === a.mountId)
    if (!m || m.access !== 'write') fail(403, '目录未授权写入')
    try {
      const journal = history(m)
      if (a.action === 'history') return journal.history({}).items
      if (a.action === 'revert') {
        const result = journal.revert({ operationId: a.operationId, actor })
        refresh(m)
        return result
      }
      if (!['write', 'delete'].includes(a.action) || typeof a.reason !== 'string' || !a.reason.trim())
        fail(400, '请提供修改理由')
      const previous = a.id ? read(a.id, a.version) : null
      if (
        previous
          ? previous.mountId !== m.id || previous.version !== a.version
          : a.version !== 0 || a.action === 'delete'
      )
        fail(409, '文件版本冲突')
      const path = previous?.path ?? a.path
      if (!previous && m.entries.some((e) => e.path === path && !e.missing)) fail(409, '文件已存在')
      const after = a.action === 'delete' ? null : a.body
      if (a.action === 'write') {
        if (typeof after !== 'string' || !after.trim() || Buffer.byteLength(after) > 262144)
          fail(400, '正文需在 256 KiB 内')
        parsePage(path, after)
      }
      const result = journal.commit({
        path,
        before: previous?.body ?? null,
        after,
        actor,
        reason: a.reason,
        kind: after === null ? 'remove' : 'save',
      })
      refresh(m)
      const e = m.entries.find((x) => x.path === path)
      if (e && (actor !== 'owner' || a.exported)) {
        e.queued = e.version
        save(m)
      }
      return { ...result, id: e?.id, version: e?.version }
    } catch (e) {
      if (e.status) throw e
      fail(409, '写回被拒绝，请检查文件、版本及权限')
    }
  }
  let wait: NodeJS.Timeout, running: string, jobs: any, model: any
  const requested = new Set<string>()
  function pump(demand?: string) {
    const entry = locations.get(demand)
    if (entry?.m.strategy === 'demand' && entry.e.version !== entry.e.queued) requested.add(demand)
    if (!model || disposed || !jobs || (running && wait && !demand)) return
    if (running) {
      let state
      try {
        state = jobs.read(running).state
      } catch {
        running = null
      }
      if (['queued', 'extracting', 'resolving', 'planning', 'validating', 'committing'].includes(state)) {
        clearTimeout(wait)
        wait = setTimeout(() => {
          wait = null
          pump()
        }, 1000)
        wait.unref()
        return
      }
      running = null
    }
    for (const { m, e } of locations.values()) {
      if (
        !live.has(e.id) ||
        e.queued === e.version ||
        !(m.strategy === 'auto' || (requested.has(e.id) && m.strategy === 'demand'))
      )
        continue
      const sources = [{ pageId: e.id, revision: e.version }]
      try {
        const j = jobs.start(
          {
            sources,
            mode: 'publish',
            reason: '目录增量编纂',
            idempotencyKey: 'md:' + e.id + ':' + e.version,
          },
          model,
        )
        e.queued = e.version
        save(m)
        requested.delete(e.id)
        running = j.id
        clearTimeout(wait)
        wait = setTimeout(() => {
          wait = null
          pump()
        }, 1000)
        wait.unref()
      } catch {
        return
      }
      return
    }
  }
  for (const m of mounts) for (const e of m.entries) locations.set(e.id, { m, e })
  sync()
  const retry = setInterval(() => {
    for (const m of mounts) if (offline.has(m.id)) refresh(m)
    pump()
  }, 30000)
  retry.unref()
  return {
    epoch(id) {
      return locations.get(id)?.m.epoch ?? 0
    },
    hasMounts: () => !!mounts.length,
    retained(id, v) {
      const e = locations.get(id)?.e
      return !e?.missing && e?.version === v && ['offline', 'detached'].includes(status(id))
    },
    rows,
    read,
    status,
    list,
    manage,
    mutate,
    pump,
    configure(j, local) {
      jobs = j
      model = local
      pump()
    },
    pieces(id, v) {
      return split(read(id, v).body).passages
    },
    close() {
      disposed = true
      clearTimeout(pending)
      clearTimeout(wait)
      clearInterval(retry)
      mounts.forEach(forget)
    },
  }
}
