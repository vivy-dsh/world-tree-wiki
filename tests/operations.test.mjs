import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openSpaces } from '../src/space.ts'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
const setup = (t) => {
  const file = join(mkdtempSync(join(tmpdir(), 'tree-w1-')), 'tree.db')
  const spaces = openSpaces(file)
  t.after(() => spaces.close())
  const db = spaces.get()
  db.save({ id: 'rules', body: '封账后冲正', version: 0 })
  db.save({ id: 'order', body: '退款', version: 0 })
  const actor = { id: 's', epoch: db.configure('auto', 's').epoch }
  const evidence = [db.evidence('冲正', 'rules')[0].ref]
  const request = {
    idempotencyKey: 'k',
    reason: '调整审核',
    evidence,
    changes: [
      { op: 'create', slug: 'adr', body: '新规则 [[rules]]', expected: 0 },
      { op: 'update', pageId: 'order', body: '退款 [[adr]]', expected: 1 },
      { op: 'rename', pageId: 'rules', slug: 'settle', folder: '财务', expected: 1 },
    ],
  }
  return { file, spaces, db, actor, request }
}
const undo = (r) => ({
  operationId: r.operationId,
  reason: '撤销',
  idempotencyKey: 'undo' + r.operationId,
})
test('stable refs, replay, whole batch inverse and redo', (t) => {
  const { db, actor, request } = setup(t)
  const r = db.apply(request, actor)
  assert.equal(db.apply(request, actor).operationId, r.operationId)
  assert.throws(() => db.apply({ ...request, reason: '偷换' }, actor), /KEY_REUSED/)
  assert.equal(db.read('rules').meta.slug, 'settle')
  assert.ok(db.read('rules').backlinks.includes('adr'))
  assert.throws(() => db.resolve(request.evidence[0]), /STALE_REF/)
  assert.equal(db.resolve(request.evidence[0], true).text, '封账后冲正')
  const inverse = db.apply(undo(r), actor)
  assert.equal(db.read('rules').meta.slug, 'rules')
  assert.throws(() => db.read('adr'), { status: 404 })
  db.apply(undo(inverse), actor)
  assert.equal(db.read('order').version, 4)
  assert.equal(db.detail(r.operationId).actor, 's')
})
test('new dependencies and edits reject entire inverse', (t) => {
  const { db, actor, request } = setup(t)
  const r = db.apply(request, actor)
  db.save({ id: 'external', body: '[[adr]]', version: 0 })
  assert.throws(() => db.apply(undo(r)), /REVERT_CONFLICT/)
  db.save({ id: 'order', version: 2, body: '用户新内容' })
  assert.throws(() => db.apply(undo(r)), /REVERT_CONFLICT/)
  assert.equal(db.read('order').body, '用户新内容')
  assert.equal(db.read('rules').version, 2)
  assert.equal(db.read('adr').version, 1)
})
test('SQLite abort midway and before receipt never leaves partial writes', (t) => {
  const { db, file, actor, request } = setup(t)
  const sql = new DatabaseSync(file)
  for (const [table, condition] of [
    ['revisions', "WHEN NEW.id='order'"],
    ['operations', ''],
  ]) {
    sql.exec(
      'CREATE TRIGGER inject BEFORE INSERT ON ' +
        table +
        ' ' +
        condition +
        " BEGIN SELECT RAISE(ABORT,'interrupted'); END",
    )
    assert.throws(() => db.apply(request, actor), /interrupted/)
    assert.equal(db.read('order').version, 1)
    assert.throws(() => db.read('adr'), { status: 404 })
    sql.exec('DROP TRIGGER inject')
  }
  sql.close()
})
test('separate spaces, revoke in-flight draft, recover without inherited grants', async (t) => {
  const { spaces, db, actor, request } = setup(t)
  const other = spaces.get(spaces.create('另一个库').id)
  other.save({ id: 'rules', version: 0, body: '不同' })
  assert.throws(() => other.resolve(request.evidence[0]), { status: 400 })
  const pending = db.stage({ id: 'draft', body: '未提交', version: 0 }, actor)
  const b = spaces.backup('default')
  db.configure('off')
  await assert.rejects(pending, { status: 403 })
  assert.throws(() => db.apply(request, actor), { status: 403 })
  const restored = spaces.get(spaces.create('恢复', b.id).id)
  assert.equal(restored.read('rules').body, '封账后冲正')
  assert.equal(restored.policy('s').mode, 'off')
  assert.equal(restored.maintenance().drafts.length, 0)
})

test('inverse restores a pre-existing unresolved wiki link but blocks a later edit', (t) => {
  const { db, actor, request } = setup(t)
  db.save({ id: 'project', body: '入口 [[adr]]', version: 0 })
  assert.ok(db.read('project').missing.includes('adr'))
  const created = db.apply(request, actor)
  assert.ok(db.read('project').edges.includes('adr'))
  const reverted = db.apply(undo(created), actor)
  assert.ok(db.read('project').missing.includes('adr'))
  assert.equal(db.read('project').version, 1)
  const redo = db.apply(undo(reverted), actor)
  db.save({ id: 'project', body: '更新入口 [[adr]]', version: 1 })
  assert.throws(() => db.apply(undo(redo), actor), /REVERT_CONFLICT/)
})
