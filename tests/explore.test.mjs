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
