import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openLibrary } from '../src/library.mjs'
import { createApp } from '../src/server.mjs'
import { kernelReady } from '../src/kernel.mjs'

test('originals, CAS drafts, receipts, rollback and retirement survive client restarts', async (t) => {
  const file = join(mkdtempSync(join(tmpdir(), 'tree-')), 'wiki.db')
  let w = openLibrary(file)
  t.after(() => w.close())
  const id = 'draft1',
    raw = '# 订单退款\n\n原文🌲结算记录',
    body = '# 订单退款\n\n[[orders]] [[待补充]]'
  const input = { id, version: 0, raw, body }
  const d = await w.stage(input)
  assert.equal((await w.stage(input)).token, d.token)
  if (kernelReady()) assert.equal(d.report.matches.orders, 1)
  assert.throws(() => w.read(id), { status: 404 })
  assert.equal(w.evidence('结算记录', null).length, 0)
  w.close()
  w = openLibrary(file)
  assert.equal(w.getDraft(d.token).raw, raw)
  const publish = { action: 'publish', token: d.token }
  assert.equal(w.transition(publish).version, 1)
  assert.equal(w.transition(publish).version, 1)
  assert.equal(w.read(id).body, body)
  assert.equal(w.evidence('结算记录', null)[0].id, id)
  assert.ok(w.read('orders').backlinks.includes(id))
  assert.ok(w.maintenance().issues.some((p) => p.id === id))
  await assert.rejects(w.stage({ ...input, id: 'duplicate' }), { status: 409 })
  const next = await w.stage({ id, body: '新版', raw: '新版', version: 1 })
  w.save({ id, version: 1, body: '人工编辑' })
  assert.throws(() => w.transition({ ...publish, token: next.token }), { status: 409 })
  assert.equal(w.getDraft(next.token).current, 2)
  const merged = await w.stage({ id, body: '新版与人工编辑', version: 2, token: next.token })
  assert.throws(() => w.transition({ ...publish, token: next.token }), { status: 409 })
  w.transition({ ...publish, token: merged.token })
  assert.equal(w.original(id, 3).raw, '新版')
  w.save({ id, version: 3, body, restore: 1 })
  assert.equal(w.original(id, 4).raw, raw)
  w.transition({ action: 'archive', id, version: 4 })
  assert.equal(w.evidence('结算记录', null).length, 0)
  assert.ok(!w.read('orders').backlinks.includes(id))
  assert.throws(() => w.read(id), { status: 404 })
  w.transition({ action: 'unarchive', id, version: 5 })
  assert.equal(w.read(id).version, 6)
  assert.equal(w.original(id, 6).raw, raw)
})
test('local API works with invalid remote settings and no external services', async (t) => {
  const app = createApp(':memory:', { WEKNORA_BASE_URL: 'bad' })
  await new Promise((r) => app.listen(0, '127.0.0.1', r))
  t.after(() => app.close())
  const api = async (path, data) => {
    const r = await fetch(
      'http://127.0.0.1:' + app.address().port + '/api/v1/' + path,
      data
        ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }
        : {},
    )
    assert.equal(r.status, 200)
    return r.json()
  }
  const { token } = await api('drafts', { id: 'offline', version: 0, body: '原始资料' })
  assert.equal((await api('maintenance')).drafts.length, 1)
  await api('transition', { action: 'discard', token })
  assert.equal((await api('maintenance')).drafts.length, 0)
  const staged = await api('drafts', { id: 'offline', version: 0, body: '原始资料' })
  await api('transition', { action: 'publish', token: staged.token })
  assert.equal((await api('evidence?q=资料'))[0].id, 'offline')
  assert.equal((await api('original?id=offline&version=1')).raw, '原始资料')
})

import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { generate, localModel } from '../src/generate.mjs'
test('upgrade revisions-only DB and preserve original through manual draft edits', async (t) => {
  const file = join(mkdtempSync(join(tmpdir(), 'tree-')), 'old.db')
  const old = new DatabaseSync(file)
  old.exec(
    "CREATE TABLE revisions(id TEXT,version INTEGER,body TEXT,saved TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(id,version));INSERT INTO revisions(id,version,body) VALUES('old',1,'# Old')",
  )
  old.close()
  const db = openLibrary(file)
  t.after(db.close)
  assert.equal(db.search().length, 1)
  const publish = async (input) => {
    const d = await db.stage({ id: 'old', ...input })
    return db.transition({ action: 'publish', token: d.token })
  }
  await publish({ version: 1, body: '摘要', raw: '原始文档' })
  await publish({ version: 2, body: '新摘要' })
  assert.equal(db.original('old', 3).raw, '原始文档')
  assert.equal(db.read('old', 1).body, '# Old')
})
test('generation is preview-only, model is loopback-only, citations must resolve', async (t) => {
  const db = openLibrary(':memory:')
  t.after(db.close)
  const { token } = await db.stage({ id: 'fact', version: 0, body: '事实一。事实二。' })
  const d = db.getDraft(token)
  assert.match((await generate(d, 'extract')).body, /事实一。 〔原文 1〕/)
  assert.equal(localModel({ WORLD_TREE_CHAT_URL: 'https://example.org', WORLD_TREE_MODEL: 'test' }), null)
  if (kernelReady()) {
    let content = '# 条目\n结论〔原文 2〕'
    const server = createServer((req, res) =>
      res.end(JSON.stringify({ choices: [{ message: { content } }] })),
    )
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
    t.after(() => server.close())
    const model = localModel({
      WORLD_TREE_CHAT_URL: 'http://127.0.0.1:' + server.address().port,
      WORLD_TREE_MODEL: 'test',
    })
    await assert.rejects(generate(d, 'model', model), { status: 502 })
    content = '# 条目\n结论〔原文 1〕'
    assert.equal((await generate(d, 'model', model)).body, content)
  }
  assert.equal(db.getDraft(token).body, '事实一。事实二。')
  assert.throws(() => db.read('fact'), { status: 404 })
})
test('append sources without renumbering previous citations, restore the old manifest', async (t) => {
  const db = openLibrary(':memory:')
  t.after(db.close)
  const id = 'merged'
  const one = await db.stage({ id, version: 0, body: '第一份来源' })
  db.transition({ action: 'publish', token: one.token })
  const two = await db.stage({ id, version: 1, append: true, raw: '第二份来源', body: '草稿' })
  const d = db.getDraft(two.token)
  assert.equal(d.chunks[1].source, 2)
  const edit = await db.stage({ id, version: 1, token: d.token, body: '结论〔原文 2〕' })
  db.transition({ action: 'publish', token: edit.token })
  assert.deepEqual(db.original(id, 2).sources, ['第一份来源', '第二份来源'])
  assert.equal(db.evidence('第二份', id)[0].chunk, 2)
  await assert.rejects(db.stage({ id, version: 2, body: '错误', raw: '第一份来源', append: true }), {
    status: 409,
  })
  db.save({ id, version: 2, restore: 1, body: '第一份来源' })
  assert.deepEqual(db.original(id, 3).sources, ['第一份来源'])
  assert.equal(db.evidence('第二份', id).length, 0)
})
