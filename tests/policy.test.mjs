import { test } from 'node:test'
import assert from 'node:assert/strict'
import { policy } from '../src/policy.ts'
import { renderClaims, selectionMessages } from '../src/extract.ts'
const chunk = (text, id, n = 1) => ({
  handle: 'c' + n,
  text,
  ref: { pageId: id, revision: 1, chunkId: n },
})
test('policies keep source scope, exceptions and dated behavior outside example fences', () => {
  const a =
    '# Options\nDefault is on.\n::: correct\nExamples of **correct** code:\n```js\nThis must be ignored.'
  const b =
    'More must be ignored.\n```\nUnless local, require HTTPS.\nDeprecated since v2.\n模块依赖配置文件。'
  const body = a + '\n' + b
  const result = policy(body, 'guide.md', [chunk(a, 'doc'), chunk(b, 'doc', 2)])
  assert.deepEqual(
    result.contracts.map((f) => f.facet),
    ['默认', '例外', '时效', '依赖'],
  )
  assert.equal(result.narrative.length, 0)
  for (const f of result.contracts) {
    assert.equal(f.section, 'Options')
    assert([a, b][f.ref.chunkId - 1].includes(f.quote))
  }
  assert.notEqual(result.title, policy(body, 'guide.md', [chunk(body, 'other')]).title)
  assert.match(renderClaims(result.contracts), /时效 · Options/)
})
test('a split paragraph keeps only verifiable sentences and skips formatting', () => {
  const a = 'Allow an empty case.',
    b = 'The default is strict.'
  const r = policy(a + ' ' + b, 'case.md', [chunk(a, 'case'), chunk(b, 'case', 2)])
  assert.deepEqual(
    r.contracts.map((f) => f.quote),
    [a, b],
  )
  assert.deepEqual(
    JSON.parse(selectionMessages([{ title: 'private title', text: b, handle: 's1' }])[1].content),
    [{ text: b, handle: 's1' }],
  )
})
test('only a valid selection may abstain, legacy extraction remains fail-closed', async () => {
  const { parseFacts } = await import('../src/extract.ts')
  assert.throws(() => parseFacts('{"items":[]}', []))
  assert.deepEqual(parseFacts('{"items":[]}', [], true), [])
  assert.throws(() => parseFacts('{"items":[{}]}', [], true))
})
