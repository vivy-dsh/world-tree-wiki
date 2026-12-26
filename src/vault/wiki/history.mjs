import fs from 'node:fs'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import Database from '../database.mjs'
import { isSensitiveText } from '../recall/sensitive.mjs'
import { parsePage } from './parse.mjs'
import { fail, locations, publish, readDisplaced, snapshot, stageFile } from './publish.mjs'

const hash = data => data === null ? null : createHash('sha256').update(data).digest('hex')
const fields = 'operationId, path, actor, reason, source, at, status, kind'

// Use unchanged, unique lines as anchors. Repetitions without anchors form
// one conservative edit range. Keep each newline with the following line so
// appending to an unterminated page does not rewrite the last line.
const lines = text => text.match(/^[^\r\n]+|(?:\r\n|\n|\r)[^\r\n]*/g) ?? []

function anchors(rows) {
  const seen = new Map()
  rows.forEach((line, index) => seen.set(line, seen.has(line) ? -1 : index))
  return seen
}

function edits(base, other) {
  const from = anchors(base)
  const to = anchors(other)
  const changes = []
  let i = 0, j = 0, ambiguous = false
  function gap(end, next) {
    let prefix = 0, suffix = 0
    const length = Math.min(end - i, next - j)
    while (prefix < length && base[i + prefix] === other[j + prefix]) prefix++
    if (i + prefix === end && j + prefix === next) return
    while (suffix < length && base[end - suffix - 1] === other[next - suffix - 1]) suffix++
    // Two identical adjacent lines, one deleted: do not guess which survived.
    if (prefix + suffix > length) ambiguous = true
    changes.push({ start: i + prefix, end: end - suffix, rows: other.slice(j + prefix, next - suffix) })
  }
  base.forEach((line, index) => {
    const match = to.get(line)
    if (from.get(line) !== index || match === undefined || match === -1) return
    // An anchor moved across another anchor, possibly into another section.
    // Treating that as a deletion plus insertion would undo the wrong line.
    if (match < j) { ambiguous = true; return }
    gap(index, match)
    i = index + 1
    j = match + 1
  })
  gap(base.length, other.length)
  return ambiguous ? null : changes
}

function inverse(before, after, current) {
  if (current === after) return { preview: before, conflict: false }
  const conflict = { preview: null, conflict: true }
  if (current === null || before === null || after === null) return conflict
  const base = lines(after)
  const undo = edits(base, lines(before))
  const later = edits(base, lines(current))
  if (!undo || !later) return conflict
  const result = []
  let cursor = 0, insertion = -1
  for (const { start, end, rows } of [...undo, ...later].sort((a, b) => a.start - b.start || a.end - b.end)) {
    if (start < cursor || (start === end && insertion === start)) return conflict
    if (start === end) insertion = start
    result.push(base.slice(cursor, start).join(''), rows.join(''))
    cursor = end
  }
  return { preview: result.join('') + base.slice(cursor).join(''), conflict: false }
}

function checkId(id) {
  if (typeof id !== 'string' || !/^[\w.:-]{1,256}$/.test(id)) fail('invalid_operation')
}

function result(row) {
  const { status, operationId, path, afterHash } = row
  if (status !== 'committed' && status !== 'unchanged') fail(status === 'not_applied' ? 'not_applied' : 'conflict')
  return { status, operationId, path, afterHash, ...(row.after === null ? { removed: true } : {}) }
}

function samePage(row, current, fileId) {
  if (row.after === null || current === null) return row.after === current
  // A creation can be quarantined only while the original file occupies
  // the path. For edits, a stable page ID survives an editor's atomic save.
  if (row.before === null) return fileId === row.nextId
  try {
    const saved = parsePage(row.path, row.after)
    const live = current === row.after ? saved : parsePage(row.path, current)
    if (saved.unsafe || live.unsafe || saved.id !== live.id) return false
    return !!saved.id || fileId === row.nextId
  } catch {
    return false
  }
}

// The vault is authoritative. This private database is intentionally separate
// from the rebuildable index. No SQL transaction crosses a filesystem publish.
export function openHistory({ dir, resolveFile, guard = () => {}, validateRevert }) {
  const database = join(dir, 'history.sqlite')
  let db, busy = false, closed = false

  function connect() {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    const existing = fs.lstatSync(database, { throwIfNoEntry: false })
    if (fs.lstatSync(dir).isSymbolicLink() || (existing && (!existing.isFile() || existing.nlink !== 1))) fail('forbidden')
    db = new Database(database)
    db.pragma('synchronous = FULL')
    db.exec(`CREATE TABLE IF NOT EXISTS operations (
      operationId TEXT PRIMARY KEY, requestHash TEXT NOT NULL, path TEXT NOT NULL,
      actor TEXT, reason TEXT, source TEXT, at TEXT, status TEXT NOT NULL, kind TEXT,
      before TEXT, after TEXT, beforeHash TEXT, afterHash TEXT,
      token TEXT NOT NULL, oldId TEXT, nextId TEXT, copyId TEXT
    )`)
  }

  function run(task) {
    if (closed) fail('unavailable')
    if (busy) fail('conflict')
    busy = true
    try {
      if (guard() === false) fail('forbidden')
      if (!db) connect()
      for (const row of db.prepare("SELECT * FROM operations WHERE status='prepared'").all()) settle(row)
      return task()
    } catch (error) {
      // Never forward native errors (they can contain absolute paths).
      fail(/^[a-z][a-z0-9_]*$/.test(error.code) ? error.code : 'unavailable')
    } finally {
      busy = false
    }
  }

  function lookup(operationId) {
    checkId(operationId)
    const row = db.prepare('SELECT * FROM operations WHERE operationId=?').get(operationId)
    if (row && (hash(row.before) !== row.beforeHash || hash(row.after) !== row.afterHash)) fail('unavailable')
    return row
  }

  function receipt({ operationId, requestHash }) {
    if (operationId == null) return null
    const row = lookup(operationId)
    if (!row) return null
    if (row.requestHash !== requestHash) fail('conflict')
    return result(row)
  }

  function inspect(row) {
    const files = locations(dir, resolveFile(row.path), row.token)
    const actual = readDisplaced(files, (original, copy) => {
      // The cross-volume copy has a different file identity. Persist the
      // proof before releasing the original link so recovery can verify it.
      if (original.id === row.oldId && original.text === row.before) {
        db.prepare('UPDATE operations SET copyId=? WHERE operationId=?').run(copy.id, row.operationId)
      }
    })
    const current = snapshot(files.file)
    const oldMatches = actual.text === row.before && (actual.id === row.oldId || (row.copyId && actual.id === row.copyId))
    const newMatches = current.text === row.after && current.id === row.nextId
    const untouched = actual.id === null && current.id === row.oldId && current.text === row.before
    const status = oldMatches && newMatches ? 'committed' : untouched ? 'not_applied' : 'conflict'
    // Only retire our own verified temporary copy. Its bytes remain in SQLite.
    if (row.nextId && fs.existsSync(files.stage)) {
      const staged = snapshot(files.stage)
      if (staged.id === row.nextId && staged.text === row.after) fs.unlinkSync(files.stage)
    }
    return status
  }

  function settle(row) {
    if (guard() === false) fail('forbidden')
    let status
    try {
      status = inspect(row)
    } catch (error) {
      // A competing link, invalid file or ambiguous path is unsafe to read.
      // Its operation must not keep unrelated pages from opening on restart.
      if (!['forbidden', 'invalid_utf8', 'conflict'].includes(error.code)) throw error
      status = 'conflict'
    }
    db.prepare('UPDATE operations SET status=? WHERE operationId=?').run(status, row.operationId)
    return { ...row, status }
  }

  function commit({ path, before, after, actor = 'human', reason = '', source = '', kind = 'save',
    operationId = randomUUID(), requestHash = hash(JSON.stringify([path, before, after, actor, reason, source, kind])) },
    expectedId) {
    const prior = lookup(operationId)
    if (prior) {
      const request = { requestHash, path, before, after, actor, reason, source, kind }
      if (Object.keys(request).some(key => prior[key] !== request[key])) fail('conflict')
      return result(prior)
    }
    if (after === null && ((kind !== 'revert' && kind !== 'remove') || before === null)) fail('invalid_operation')
    if ([before, after, reason, source].some(isSensitiveText)) fail('forbidden')
    for (const text of [before, after]) {
      if (text !== null && (typeof text !== 'string' || !text.isWellFormed() || text.includes('\0'))) fail('invalid_utf8')
    }
    const file = resolveFile(path)
    const previous = snapshot(file)
    if (expectedId !== undefined && previous.id !== expectedId) fail('conflict')
    if (previous.text !== before) fail(before === null ? 'exists' : 'conflict')
    const row = {
      operationId, requestHash, path, actor, reason, source, kind, at: new Date().toISOString(),
      status: before === after ? 'unchanged' : 'prepared', before, after,
      beforeHash: hash(before), afterHash: hash(after), token: randomUUID(), oldId: previous.id, nextId: null,
    }
    db.prepare(`INSERT INTO operations VALUES (
      @operationId, @requestHash, @path, @actor, @reason, @source, @at, @status, @kind,
      @before, @after, @beforeHash, @afterHash, @token, @oldId, @nextId, NULL
    )`).run(row)
    if (before === after) return result(row)

    const files = locations(dir, file, row.token)
    let failed
    try {
      if (after !== null) {
        row.nextId = stageFile(files.stage, after)
        db.prepare('UPDATE operations SET nextId=? WHERE operationId=?').run(row.nextId, operationId)
      }
      if (guard() === false) fail('forbidden')
      if (resolveFile(path) !== file) fail('conflict')
      const last = snapshot(file)
      if (last.id !== row.oldId || last.text !== before) fail('conflict')
      publish(files, row)
    } catch (error) {
      failed = error
    }
    const settled = settle(row)
    if (failed && settled.status === 'not_applied') throw failed
    return result(settled)
  }

  function compare({ operationId }) {
    const row = lookup(operationId)
    if (!row) fail('not_found')
    const { path, before, after, status } = row
    const files = locations(dir, resolveFile(path), row.token)
    const { text: current, id } = snapshot(files.file)
    if ([before, after, current].some(isSensitiveText)) fail('forbidden')
    const view = { path, before, after, current }
    if (status === 'committed' && samePage(row, current, id)) {
      return { fileId: id, view: { ...view, ...inverse(before, after, current) } }
    }
    const actual = snapshot(files.backup).text
    if (actual !== null && actual !== before && !isSensitiveText(actual)) view.displaced = actual
    return { fileId: id, view: { ...view, conflict: true, preview: null } }
  }

  const diff = args => compare(args).view

  function revert({ operationId, actor = 'human' }) {
    checkId(operationId)
    const base = 'revert-' + hash(operationId)
    const requestHash = hash('revert:' + operationId)
    let id = base, prior = lookup(id)
    // A proven non-publication may be retried without losing its audit trail.
    // Never route around a conflict or a successful receipt.
    for (let attempt = 1; prior?.status === 'not_applied' && prior.requestHash === requestHash; attempt++) {
      id = base + '-' + attempt
      prior = lookup(id)
    }
    if (prior) {
      const current = snapshot(resolveFile(prior.path))
      if (prior.requestHash !== requestHash || current.id !== prior.nextId || current.text !== prior.after) fail('conflict')
      return result(prior)
    }
    const { fileId, view: { path, current, conflict, preview } } = compare({ operationId })
    if (conflict) fail('conflict')
    if (validateRevert?.(path, preview) === false) fail('conflict')
    return commit({
      path, before: current, after: preview, actor, kind: 'revert',
      operationId: id, requestHash, reason: '撤回修改', source: operationId,
    }, fileId)
  }

  function history({ path } = {}) {
    const sql = `SELECT ${fields} FROM operations${path ? ' WHERE path=?' : ''} ORDER BY rowid DESC`
    return { items: db.prepare(sql).all(...(path ? [path] : [])) }
  }

  function close() {
    closed = true
    db?.close()
  }

  if (fs.existsSync(database)) {
    try { run(() => {}) } catch (error) { close(); throw error }
  }
  const wrap = fn => args => run(() => fn(args))
  return { commit: wrap(commit), receipt: wrap(receipt), history: wrap(history), diff: wrap(diff), revert: wrap(revert), close }
}
