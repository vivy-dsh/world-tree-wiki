import test from 'node:test'
import assert from 'node:assert/strict'
import { openLibrary } from '../dist/src/library.js'
function setup(t) {
  const db = openLibrary(':memory:', false)
  t.after(() => db.close())
  for (const [id, body] of [
    ['one', '# Plan\nUse database A'],
    ['two', '# Current\nUse database B'],
  ])
    db.save({ id, body, version: 0 })
  const id = 'Storage',
    claims = db.topics.prepare({ query: 'database', id })
  const input = { id, expected: 0, idempotencyKey: 'new', reason: 'sources', claims }
  return { db, input, claims, id }
}
test('merge original excerpts, refresh and rollback without mutating originals', (t) => {
  const { db, input, claims, id } = setup(t)
  assert.equal(claims.length, 2)
  assert.throws(() => db.topics.publish({ ...input, claims: [{ ...claims[0], quote: 'fake' }] }), {
    status: 409,
  })
  const result = db.topics.publish(input)
  assert.equal(db.topics.publish(input).operationId, result.operationId)
  assert.equal(db.read(id).meta.claims.length, 2)
  assert.match(db.read(id).body, /database A/)
  db.save({ id: 'one', version: 1, body: '# Changed\nUse database C' })
  assert.doesNotMatch(db.read(id).body, /database A/)
  const next = db.topics.publish({
    ...input,
    idempotencyKey: 'refresh',
    expected: 1,
    claims: db.topics.prepare({ query: 'database', id }),
  })
  assert.match(db.read(id).body, /database C/)
  db.apply({ operationId: next.operationId, reason: 'rollback', idempotencyKey: 'undo' })
  assert.equal(db.read(id).stale, 1)
  assert.equal(db.read('one').version, 2)
})
