import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kernelReady } from '../src/kernel.mjs'
import { createApp } from '../src/server.mjs'
import { openLibrary } from '../src/library.mjs'

test('title/body rank fusion preserves evidence channels; only explicit edges add neighbors', (t) => {
  const db = openLibrary(':memory:')
  t.after(db.close)
  db.save({ id: 'one', version: 0, body: '# Alpha\n[[two]]' })
  db.save({ id: 'two', version: 0, body: '# Archive\nSource text' })
  db.save({ id: 'three', version: 0, body: '# Unrelated\nAlpha' })
  const hits = db.search('Alpha')
  assert.deepEqual(hits.find((p) => p.id === 'one').channels, ['headline', 'body'])
  assert.deepEqual(hits.find((p) => p.id === 'three').channels, ['body'])
  assert.equal(hits.find((p) => p.id === 'two').from, 'one')
  assert.equal(hits[0].id, 'one')
})

test('local WeKnora passages preserve rune offsets and reject stale versions', async (t) => {
  const app = createApp(':memory:')
  await new Promise((r) => app.listen(0, '127.0.0.1', r))
  t.after(() => app.close())
  const api = 'http://127.0.0.1:' + app.address().port + '/api/v1/'
  const raw = '# 账本\n\n' + '跨月冲正🌲，按原凭证号核实。\n\n'.repeat(100)
  const write = await fetch(api + 'pages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'ledger2', body: raw, version: 0 }),
  })
  assert.equal(write.status, 200)
  if (kernelReady()) {
    const preview = await fetch(api + 'preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'repeat', body: '重复的长段落'.repeat(500), version: 0 }),
    })
    assert.equal((await preview.json()).quality.repeated, true)
  }
  const path = api + 'passages?id=ledger2&q=冲正&version='
  assert.equal((await fetch(path + '2')).status, 409)
  const result = await fetch(path + '1')
  if (!kernelReady()) {
    assert.equal(result.status, 503)
    return
  }
  assert.equal(result.status, 200)
  const { strategy, passages } = await result.json()
  assert.ok(strategy)
  assert.ok(passages.length > 1)
  assert.ok(passages.some((p) => p.snippet?.includes('冲正')))
  for (const part of passages)
    assert.equal(part.text, Array.from(raw).slice(part.start, part.end).join(''))
})
