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

test('effective time, knowledge cutoff, concurrent scopes and superseding decisions stay distinct', async (t) => {
  const { db, input, id } = setup(t)
  const choose = (index, expected, from, scope = 'desktop') =>
    db.topics.publish({
      ...input,
      expected,
      idempotencyKey: String(expected),
      decision: { scope, index, from },
    })
  choose(0, 0, '2024-01-01')
  const knownAt = db.read(id).meta.recordedAt
  await new Promise((r) => setTimeout(r, 10))
  choose(1, 1, '2024-08-01')
  choose(0, 2, '2024-04-01', 'server')
  const read = (args) => db.topics.timeline({ id, ...args }).current
  assert.equal(read({ knownAt, at: '2024-09-01' })[0].index, 0)
  assert.equal(read({ at: '2024-09-01', scope: 'desktop' })[0].index, 1)
  assert.equal(read({ at: '2024-06-01', scope: 'desktop' })[0].index, 0)
  assert.equal(read({}).length, 2)
  const clue = db.explore({ task: 'Storage', entry: id }).items.find((x) => x.id === id)
  assert.equal(clue.scopes, 2)
  assert.equal(clue.scopeRequired, true)
  assert.equal(clue.ruling, undefined)
  assert.equal(
    db.explore({ task: 'Storage', scope: 'desktop' }).items.find((x) => x.id === id).ruling.quote,
    input.claims[1].quote,
  )
  assert.equal(read({ knownAt: '2020-01-01' }).length, 0)
  db.topics.publish({
    ...input,
    expected: 3,
    claims: [...input.claims].reverse(),
    idempotencyKey: 'reorder',
  })
  assert.equal(read({ scope: 'desktop' })[0].selected.quote, input.claims[1].quote)
  assert.throws(
    () =>
      db.topics.publish({
        ...input,
        expected: 4,
        claims: [input.claims[0], input.claims[0]],
        idempotencyKey: 'dup',
      }),
    { status: 400 },
  )
  db.save({ id: 'one', version: 1, body: '# changed' })
  assert.equal(read({}).length, 0)
})
