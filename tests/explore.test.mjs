import test from 'node:test'
import { openLibrary } from '../dist/src/library.js'
import assert from 'node:assert/strict'
test('find missing reverse links without losing exact snippet or exceeding response budget', (t) => {
  const db = openLibrary(':memory:', false)
  t.after(() => db.close())
  for (const [id, body] of [
    ['entry', '# Login\n' + 'a'.repeat(400) + ' sessionRefresh [[common]]'],
    ['common', '# Common'],
    ['mobile', '# Mobile [[entry]]'],
    ['desktop', '# Desktop [[common]]'],
  ])
    db.save({ id, version: 0, body })
  assert.match(db.search('sessionRefresh')[0].excerpt, /sessionRefresh/)
  const r = db.explore({ task: 'sessionRefresh', known: ['entry'] })
  assert.equal(r.items.find((i) => i.id === 'mobile').reason, '反向引用')
  assert.ok(r.items.find((i) => i.id === 'desktop').reason.includes('待核验'))
  assert.equal(
    r.items.some((i) => i.id === 'entry'),
    false,
  )
  assert.ok(db.explore({ task: 'sessionRefresh', budget: 128 }).bytes <= 128)
  assert.equal(db.explore({ task: 'absentMarker' }).items.length, 0)
  assert.ok(db.explore({ task: 'absentMarker', concepts: ['sessionRefresh'] }).items.length)
})

test('corpus context bridges distinct names and ambiguous topic merges require specific sources', (t) => {
  const db = openLibrary(':memory:', false)
  t.after(() => db.close())
  for (const [id, body] of [
    ['one', '# Mercury\nOrbit speed vector rotation'],
    ['two', '# Mercury\nWeather gauge pressure'],
    ['three', '# Hermes\nvector rotation motion'],
    ['four', '# Fourth\nempty'],
  ])
    db.save({ id, version: 0, body })
  const hits = db.explore({ task: 'Orbit', semantic: true })
  assert.ok(hits.items.find((p) => p.id === 'three').reason.includes('语境'))
  assert.equal(hits.items.find((p) => p.id === 'one').identity, 'one')
  const claims = db.topics.prepare({ id: 'summary', query: 'Mercury' })
  assert.equal(claims.length, 2)
  const req = { id: 'summary', expected: 0, claims, reason: 'test', idempotencyKey: 'ambiguous' }
  assert.throws(() => db.topics.publish(req), { status: 409 })
  db.topics.publish({ ...req, confirmIds: ['one', 'two'] })
  assert.equal(db.read('summary').meta.claims.length, 2)
})
