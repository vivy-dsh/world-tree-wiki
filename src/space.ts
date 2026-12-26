import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { basename, dirname, join } from 'node:path'
import { mkdirSync, existsSync } from 'node:fs'
import { fail, openLibrary } from './library.ts'

export function checkedBackup(db: DatabaseSync, file: string) {
  db.prepare('VACUUM INTO ?').run(file)
  const copy = new DatabaseSync(file, { readOnly: true })
  try {
    if (
      copy.prepare('pragma integrity_check').get().integrity_check !== 'ok' ||
      copy.prepare('pragma foreign_key_check').all().length
    )
      fail(409, '备份未通过完整性检查')
  } finally {
    copy.close()
  }
}

export function openSpaces(file: string, seed = false) {
  const memory = file === ':memory:'
  const root = join(dirname(file), basename(file) + '.spaces')
  if (!memory) mkdirSync(root, { recursive: true })
  const catalog = new DatabaseSync(memory ? file : join(root, 'catalog.sqlite'))
  catalog.exec(`CREATE TABLE IF NOT EXISTS libraries(id TEXT PRIMARY KEY,name TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS backups(id TEXT PRIMARY KEY,library TEXT,saved TEXT DEFAULT CURRENT_TIMESTAMP);
 INSERT OR IGNORE INTO libraries VALUES('default','默认库')`)
  const instances = new Map<string, ReturnType<typeof openLibrary>>()
  function list() {
    return catalog.prepare('SELECT id,name FROM libraries ORDER BY rowid').all()
  }
  function location(id: string) {
    if (id === 'default' || memory) return file
    if (!/^[0-9a-f-]{36}$/.test(id)) fail(404, '未知库')
    return join(root, id + '.sqlite')
  }
  function get(id = 'default') {
    if (typeof id !== 'string' || !catalog.prepare('SELECT 1 FROM libraries WHERE id=?').get(id))
      fail(404, '未知库')
    if (!instances.has(id)) instances.set(id, openLibrary(location(id), seed && id === 'default', id))
    return instances.get(id)!
  }
  function create(name: string, backup?: string) {
    if (typeof name !== 'string' || !name.trim() || name.length > 64) fail(400, '请填写有效库名')
    name = name.trim()
    if (catalog.prepare('SELECT 1 FROM libraries WHERE name=?').get(name)) fail(409, '库名已存在')
    const id = randomUUID()
    if (backup !== undefined) {
      if (
        memory ||
        typeof backup !== 'string' ||
        !/^[0-9a-f-]{36}$/.test(backup) ||
        !catalog.prepare('SELECT 1 FROM backups WHERE id=?').get(backup)
      )
        fail(404, '备份不存在')
      const old = new DatabaseSync(join(root, backup + '.backup'), { readOnly: true })
      try {
        checkedBackup(old, location(id))
      } finally {
        old.close()
      }
      const cloned = new DatabaseSync(location(id))
      try {
        cloned.exec("BEGIN IMMEDIATE;UPDATE policy SET mode='off',epoch=epoch+1; DELETE FROM grants;")
        cloned.exec(
          'DROP TABLE IF EXISTS ticket_link; DROP TABLE IF EXISTS ticket_log; DROP TABLE IF EXISTS project_sources; DROP TABLE IF EXISTS project_binding',
        )
        if (cloned.prepare("SELECT 1 FROM sqlite_master WHERE name='md_index'").get())
          cloned.exec('DELETE FROM md_index')
        if (cloned.prepare("SELECT 1 FROM sqlite_master WHERE name='mounts'").get())
          cloned.exec("UPDATE mounts SET data=json_set(data,'$.state','revoked','$.access','read')")
        const remap = (s) =>
          JSON.stringify(JSON.parse(s, (key, value) => (key === 'libraryId' ? id : value)))
        for (const row of cloned.prepare('SELECT rowid,data FROM attributes').all())
          cloned.prepare('UPDATE attributes SET data=? WHERE rowid=?').run(remap(row.data), row.rowid)
        for (const row of cloned.prepare('SELECT seq,record FROM operations').all())
          cloned.prepare('UPDATE operations SET record=? WHERE seq=?').run(remap(row.record), row.seq)
        if (cloned.prepare("SELECT 1 FROM sqlite_master WHERE name='jobs'").get()) {
          for (const row of cloned.prepare('SELECT id,data FROM jobs').all()) {
            const j = JSON.parse(remap(row.data))
            if (!['completed', 'no_change', 'cancelled'].includes(j.state)) {
              j.state = 'cancelled'
              j.error = '从备份恢复后需重新授权并发起任务'
            }
            cloned.prepare('UPDATE jobs SET data=?,lease=NULL WHERE id=?').run(JSON.stringify(j), row.id)
          }
        }
        cloned.exec('COMMIT')
      } finally {
        cloned.close()
      }
    }
    const lib = openLibrary(location(id), false, id, false)
    try {
      catalog.prepare('INSERT INTO libraries VALUES(?,?)').run(id, name)
      instances.set(id, lib)
    } catch (e) {
      lib.close()
      throw e
    }
    return { id, name }
  }
  function backup(id: string) {
    if (memory) fail(400, '内存库不支持持久备份')
    const key = randomUUID()
    get(id).backup(join(root, key + '.backup'))
    catalog.prepare('INSERT INTO backups(id,library) VALUES(?,?)').run(key, id)
    return { id: key }
  }
  function backups(id: string) {
    return catalog.prepare('SELECT id,saved FROM backups WHERE library=? ORDER BY rowid DESC').all(id)
  }
  function close() {
    for (const w of instances.values()) w.close()
    catalog.close()
  }
  get()
  function mounted(id: string) {
    if (memory || !existsSync(location(id))) return false
    const check = new DatabaseSync(location(id), { readOnly: true })
    try {
      return (
        !!check.prepare("SELECT 1 FROM sqlite_master WHERE name='mounts'").get() &&
        !!check.prepare("SELECT 1 FROM mounts WHERE json_extract(data,'$.state')='active'").get()
      )
    } finally {
      check.close()
    }
  }
  return { get, list, create, backup, backups, close, mounted }
}
export type Spaces = ReturnType<typeof openSpaces>
export function migrate(db: DatabaseSync, file: string) {
  const v = Number(db.prepare('PRAGMA user_version').get().user_version)
  if (v > 2) fail(409, '请使用较新版本打开知识库')
  if (v > 0) return
  if (file !== ':memory:' && db.prepare("SELECT 1 FROM sqlite_master WHERE name='revisions'").get()) {
    const path = file + '.v02-' + randomUUID() + '.backup'
    checkedBackup(db, path)
    if (!existsSync(path)) fail(409, '旧库备份失败')
  }
}
