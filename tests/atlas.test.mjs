import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { readFileSync } from 'node:fs'
const Atlas = runInNewContext(
  ['vendor/weknora/communities', 'web/atlas']
    .map((file) => readFileSync(new URL('../dist/' + file + '.js', import.meta.url), 'utf8'))
    .join('\n') + '\nAtlas',
)
test('all visible pages participate before clipping and paths respect direction', () => {
  const pages = Array.from({ length: 60 }, (_, i) => ({ id: String(i), title: String(i), edges: [] }))
  pages[0].edges = ['58', 'missing']
  pages[58].edges = ['59']
  const a = Atlas.build(pages)
  assert.equal(a.member('0'), a.member('59'))
  assert.equal(a.groups.length, 2)
  assert.equal(a.paths('0', 'out', 2).get('59').join('/'), '0/58/59')
  assert.equal(a.paths('0', 'in', 3).size, 1)
  assert.equal(a.paths('59', 'in', 1).size, 2)
  assert.equal(a.paths('0', 'both', 3).has('missing'), false)
  assert.equal(a.member('59'), Atlas.build(pages.reverse()).member('59'))
})
