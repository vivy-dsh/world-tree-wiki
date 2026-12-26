import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { openLibrary } from '../src/library.ts'
import { segments, parseFacts, materialize } from '../src/extract.ts'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const sources = (...ids) => ids.map((pageId) => ({ pageId, revision: 1 }))
const request = (id, mode = 'publish', refs = sources('memo')) => ({
  sources: refs,
  mode,
  reason: '纪要',
  idempotencyKey: id,
})
async function wait(db, job, actor) {
  for (let i = 0; i < 200; i++) {
    const j = db.jobs.read(job.id, actor)
    if (
      ['blocked', 'failed', 'preview', 'cancelled', 'completed', 'no_change', 'interrupted'].includes(
        j.state,
      )
    )
      return j
    await delay(10)
  }
  throw Error('job timeout')
}
async function setup(t, respond, file = ':memory:') {
  const db = openLibrary(file, false)
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const c of req) body += c
    const chunks = JSON.parse(JSON.parse(body).messages[1].content)
    const items = respond
      ? await respond(chunks)
      : chunks.flatMap((c) =>
          c.text
            .split('\n')
            .filter(Boolean)
            .map((quote) => ({ quote, title: quote.split('：')[0], kind: 'concept', handle: c.handle })),
        )
    res.end(
      JSON.stringify({
        choices: [
          {
            finish_reason: items === 'truncated' ? 'length' : 'stop',
            message: { content: JSON.stringify({ items }) },
          },
        ],
        usage: { prompt_tokens: 200, completion_tokens: 51 },
      }),
    )
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => {
    server.close()
    if (file === ':memory:') db.close()
  })
  const model = { url: new URL('http://127.0.0.1:' + server.address().port), name: 'fixture' }
  db.save({ id: 'memo', version: 0, body: '退款：封账后冲正。\n支付：原路退回。' })
  return { db, model, run: (input, actor) => wait(db, db.jobs.start(input, model, actor), actor) }
}
test('preview and publication use the same checkpoint; a multi-page retraction preserves other evidence', async (t) => {
  const { db, model, run } = await setup(t)
  db.save({ id: 'second', version: 0, body: '退款：封账后冲正。' })
  db.save({ id: 'human', version: 0, body: '# 支付\n人工段' })
  const j = await run(request('p', 'preview', sources('memo', 'second')))
  assert.equal(j.state, 'preview')
  assert.equal(j.plan.length, 2)
  assert.throws(() => db.read('退款'), { status: 404 })
  const result = await wait(db, db.jobs.resume(j.id, model, undefined, true))
  assert.equal(result.state, 'completed', result.error)
  assert.equal(result.reused, 2)
  assert.equal(result.input, 400)
  assert.equal(db.read('退款').meta.claims.length, 2)
  assert.match(db.read('human').body, /人工段/)
  assert.match(db.read('human').body, /原路退回/)
  assert.equal((await run(request('same'))).state, 'no_change')
  const removed = await run(request('delete', 'retract'))
  assert.equal(removed.state, 'completed', removed.error)
  assert.throws(() => db.read('memo'), { status: 404 })
  assert.match(db.read('退款').body, /冲正/)
  assert.doesNotMatch(db.read('human').body, /原路退回/)
  assert.equal(db.read('human').manual, '# 支付\n人工段')
  db.apply({ operationId: removed.operationId, reason: '撤销来源回收', idempotencyKey: 'inverse' })
  assert.match(db.read('human').body, /原路退回/)
  assert.equal(db.read('human').meta.claims[0].ref.revision, 3)
})
test('new revision hides stale knowledge before replacement or when model unavailable', async (t) => {
  const { db, run } = await setup(t)
  await run(request('a'))
  db.save({ id: 'memo', version: 1, body: '退款：需要审核。' })
  assert.doesNotMatch(db.read('退款').body, /冲正/)
  assert.equal(db.search('冲正').length, 0)
  assert.equal(db.read('退款').stale, 1)
  const r = request('b', 'publish', [{ pageId: 'memo', revision: 2 }])
  assert.equal((await wait(db, db.jobs.start(r, null))).state, 'blocked')
  const j = await run({ ...r, idempotencyKey: 'c' })
  assert.equal(j.state, 'completed', j.error)
  assert.match(db.read('退款').body, /需要审核/)
  assert.equal(db.read('支付').meta.claims.length, 0)
})
test('bad evidence, locked pages and tight budgets cannot publish', async (t) => {
  const { db, run } = await setup(t, () => [
    { title: '退款', kind: 'concept', handle: 'c1', quote: '退款：捏造' },
  ])
  const bad = await run(request('a'))
  assert.equal(bad.state, 'blocked')
  assert.equal(bad.calls, 1)
  db.jobs.budget({ calls: 1, tokens: 10, pages: 2, seconds: 30 })
  const low = await run(request('b'))
  assert.equal(low.calls, 0)
  assert.equal(low.state, 'blocked')
  assert.equal(db.search().length, 1)
  const second = await setup(t)
  second.db.apply({
    changes: [{ op: 'create', slug: '支付', locked: true, body: '人工', expected: 0 }],
    idempotencyKey: 'lock',
    reason: '人工',
  })
  assert.equal((await second.run(request('abc'))).state, 'blocked')
  assert.throws(() => second.db.read('退款'), { status: 404 })
})
test('cancellation, concurrent source edits, and revocation fence off late model results', async (t) => {
  for (const action of ['cancel', 'edit', 'revoke']) {
    const { db, model } = await setup(t, async ([c]) => {
      await delay(70)
      return [{ title: '支付', kind: 'concept', quote: '支付：原路退回。', handle: c.handle }]
    })
    const actor = { id: 'user', epoch: db.configure('auto').epoch }
    const j = db.jobs.start(request('k'), model, actor)
    await delay(15)
    if (action === 'cancel') db.jobs.cancel(j.id)
    if (action === 'edit') db.save({ id: 'memo', body: '修改', version: 1 })
    if (action === 'revoke') db.configure('off')
    const end = await wait(db, j)
    assert.ok(['cancelled', 'blocked'].includes(end.state), end.state)
    assert.throws(() => db.read('支付'), { status: 404 })
  }
})
test('checkpoint after restart, duplicate request and long Unicode segments', async (t) => {
  const file = join(mkdtempSync(join(tmpdir(), 'compile-')), 'db')
  const { db, model, run } = await setup(t, null, file)
  const job = await run(request('a', 'preview'))
  db.close()
  const restored = openLibrary(file, false)
  t.after(restored.close)
  const published = await wait(restored, restored.jobs.resume(job.id, model, undefined, true))
  assert.equal(published.state, 'completed')
  assert.equal(restored.jobs.start(request('a', 'preview'), model).operationId, published.operationId)
  const parts = segments([{ handle: 'x', text: '🍏'.repeat(8100), ref: {} }])
  assert.ok(parts.length >= 3)
  assert.throws(() => parseFacts('{"items":[{"handle":"c99"}]}', parts[0]))
})

test('money limit requires pricing before inference and records actual cost', async (t) => {
  const { db, run } = await setup(t)
  const limits = { calls: 2, tokens: 10000, pages: 4, seconds: 30, money: 1 }
  db.jobs.budget(limits)
  const denied = await run(request('no-price'))
  assert.equal(denied.state, 'blocked')
  assert.equal(denied.calls, 0)
  db.jobs.budget({ ...limits, inputPrice: 1, outputPrice: 2 })
  const result = await run(request('priced'))
  assert.equal(result.state, 'completed', result.error)
  assert.equal(result.cost, 302 / 1e6)
})

test('managed model without a fixed URL uses versioned checkpoints', async (t) => {
  const { db } = await setup(t)
  const model = {
    name: 'managed',
    cacheKey: 'v1',
    async request(options) {
      const chunks = JSON.parse(JSON.parse(options.body).messages[1].content)
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                items: [
                  {
                    title: '退款',
                    kind: 'concept',
                    quote: '退款：封账后冲正。',
                    handle: chunks[0].handle,
                  },
                ],
              }),
            },
          },
        ],
      })
    },
  }
  const run = (id) => wait(db, db.jobs.start(request(id, 'preview'), model))
  const first = await run('initial')
  assert.equal(first.state, 'preview', first.error)
  assert.equal((await run('reuse')).reused, 1)
  model.cacheKey = 'v2'
  assert.equal((await run('changed')).reused, 0)
})

test('Markdown compilation binds evidence to live revision and revocation hides derived quotes', async (t) => {
  const { writeFileSync } = await import('node:fs')
  const dir = () => mkdtempSync(join(tmpdir(), 'tree26-'))
  const { db, run } = await setup(t, undefined, join(dir(), 'test.sqlite'))
  t.after(() => db.close())
  const root = dir()
  writeFileSync(join(root, 'source.md'), '部署：使用端口八零八一。')
  const [m] = db.files.manage({ action: 'bind', root })
  const p = db.search('八零八一')[0]
  const j = await run(request('md', 'publish', sources(p.id)))
  assert.equal(j.state, 'completed', j.error)
  assert.match(db.read('部署').body, /八零八一/)
  assert.ok(db.read('部署').edges.includes(p.id))
  db.files.manage({ action: 'detach', id: m.id })
  assert.match(db.read('部署').body, /八零八一/)
  db.files.manage({ action: 'revoke', id: m.id })
  assert.equal(db.search('八零八一').length, 0)
  assert.throws(() => db.jobs.read(j.id))
  assert.throws(() => db.detail(j.operationId))
})

test('no implicit manual call, automatic incremental refresh and stale publication refusal', async (t) => {
  const { writeFileSync } = await import('node:fs')
  const dir = () => mkdtempSync(join(tmpdir(), 'tree-auto-'))
  let edit = false
  const root = dir(),
    path = join(root, 'test.md')
  const { db, model } = await setup(
    t,
    async ([c]) => {
      if (edit) writeFileSync(path, 'third revision')
      return [{ quote: c.text, title: 'Deployment', kind: 'concept', handle: c.handle }]
    },
    join(dir(), 'test.sqlite'),
  )
  t.after(() => db.close())
  db.files.configure(db.jobs, model)
  writeFileSync(path, 'Deployment: first revision')
  const [m] = db.files.manage({ action: 'bind', root })
  const policy = (strategy) => db.files.manage({ action: 'policy', id: m.id, access: 'read', strategy })
  policy('manual')
  const p = db.search('first')[0]
  db.read(p.id)
  assert.equal(db.jobs.list().length, 0)
  policy('auto')
  assert.equal((await wait(db, db.jobs.list()[0])).state, 'completed')
  db.files.manage({ action: 'sync' })
  assert.equal(db.jobs.list().length, 1)
  writeFileSync(path, 'Deployment: second revision')
  edit = true
  db.files.manage({ action: 'sync' })
  for (let i = 0; i < 200 && db.jobs.list().length === 1; i++) await delay(15)
  const j = db.jobs.list()[0]
  assert.equal((await wait(db, j)).state, 'blocked')
  assert.equal(db.read('Deployment').meta.claims.length, 0)
})

test('directory reauthorization cannot revive a running job; combined claims retain other evidence', async (t) => {
  const { writeFileSync } = await import('node:fs')
  const dir = () => mkdtempSync(join(tmpdir(), 'tree-fence-'))
  let onCall = () => {}
  const { db, run } = await setup(
    t,
    ([c]) => {
      onCall()
      return [{ title: 'Service', quote: c.text, kind: 'concept', handle: c.handle }]
    },
    join(dir(), 'test.sqlite'),
  )
  t.after(() => db.close())
  const roots = [dir(), dir()]
  for (const [i, root] of roots.entries()) {
    writeFileSync(join(root, 'guide.md'), 'Service: ' + ['red', 'blue'][i])
    db.files.manage({ action: 'bind', root })
  }
  const [m] = db.files.list()
  const red = db.search('red')[0],
    blue = db.search('blue')[0]
  const j = await run(request('two', 'publish', sources(red.id, blue.id)))
  assert.equal(j.state, 'completed', j.error)
  assert.equal(db.read('Service').meta.claims.length, 2)
  db.files.manage({ action: 'revoke', id: m.id })
  assert.equal(db.read('Service').meta.claims.length, 1)
  assert.doesNotMatch(db.read('Service').body, /red/)
  db.files.manage({ action: 'reconnect', id: m.id })
  writeFileSync(join(roots[0], 'guide.md'), 'Service: green')
  const p = db.search('green')[0]
  onCall = () => {
    db.files.manage({ action: 'detach', id: m.id })
    db.files.manage({ action: 'reconnect', id: m.id })
  }
  const blocked = await run(request('detached', 'publish', [p.ref]))
  assert.equal(blocked.state, 'blocked')
  assert.doesNotMatch(db.read('Service').body, /green/)
})
test('truncation is charged once and usage carries over to the next job', async (t) => {
  const { db, run } = await setup(t, () => 'truncated')
  const j = await run(request('cut'))
  assert.match(j.error, /截断/)
  assert.equal(j.calls, 1)
  assert.equal(db.jobs.usage().used, 251)
  assert.equal(db.jobs.usage().held, 0)
  db.jobs.budget({ ...db.jobs.budget(), dailyTokens: 251 })
  const second = await run(request('again'))
  assert.match(second.error, /每日/)
  assert.equal(second.calls, 0)
  assert.equal(db.jobs.usage().remaining, 0)
})
test('selection cannot substitute content or invent a source', () => {
  const rows = [{ handle: 'x', source: 'a', text: '原句', title: '标题' }]
  const render = (item) => JSON.parse(materialize(JSON.stringify({ items: [item] }), rows)).items[0]
  assert.equal(render({ handle: 'x' }).quote, '原句')
  assert.throws(() => render({ handle: 'bogus' }))
  assert.throws(() => render({ handle: 'x', quote: '伪造' }))
})
test('source contracts publish without generation, cite exact chunks and disappear on revoke', async (t) => {
  const { writeFileSync } = await import('node:fs')
  const dir = () => mkdtempSync(join(tmpdir(), 'wt-contract-'))
  const { db, model, run } = await setup(t, null, join(dir(), 'test.sqlite'))
  t.after(() => db.close())
  model.selectEvidence = true
  const root = dir()
  writeFileSync(
    join(root, 'Rules.md'),
    '# Service\nDefault is local.\nRemote writes are disallowed.\n::: correct\n',
  )
  const [m] = db.files.manage({ action: 'bind', root })
  const src = db.search('Default is local')[0]
  const j = await run(request('structured', 'publish', sources(src.id)))
  assert.equal(j.state, 'completed', j.error)
  assert.equal(j.calls, 0)
  assert.equal(j.plan.length, 1)
  const page = db.read(j.plan[0].id)
  assert.match(page.body, /约束 · Service/)
  assert.equal(page.meta.claims.length, 2)
  for (const c of page.meta.claims) assert(db.resolve(c.ref).text.includes(c.quote))
  db.files.manage({ action: 'revoke', id: m.id })
  assert.equal(db.search('Remote writes').length, 0)
})
