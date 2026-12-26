import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { runInNewContext } from 'node:vm'
import plugin from '../dist/src/plugin.js'

test('DSH client registers a keyed panel and tools sidebar entry', () => {
  const entries = []
  const window = {
    __ModuleLoader__: {
      load({ id, factory }) {
        assert.equal(id, plugin.name)
        factory(() => ({ createElement: (tag, props) => ({ tag, props }) })).apply({
          slots: {
            inject: (_, fn) => fn(),
            register: (slot, component) => entries.push({ slot, component }),
          },
        })
      },
    },
  }
  runInNewContext(readFileSync(new URL('../dist/src/client.js', import.meta.url), 'utf8'), { window })
  const source = readFileSync(new URL('../dist/src/client.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /iframe|wt-frame/i)
  assert.match(source, /api\/v2\/libraries/)
  assert.match(source, /独立工作台/)
  for (const label of ['关系图谱', '本地文档', '保存预算', '恢复为新库'])
    assert.ok(source.includes(label))
  assert.equal(entries.length, 2)
  const [main, sidebar] = entries
  assert.equal(main.slot.name, 'main')
  assert.equal(main.slot.key, sidebar.slot.id)
  assert.equal(sidebar.slot.name, 'sidebar.panellist')
  assert.equal(sidebar.slot.order, 28)
  assert.equal(sidebar.slot.label(), '世界树')
  assert.equal(sidebar.component({}).props['data-vivy-group'], 'tools')
})
test('owner-only DSH route and private Agent share one persisted library', async (t) => {
  const before = process.env.DSH_HOME
  process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'world-tree-'))
  t.after(() => {
    if (before) process.env.DSH_HOME = before
    else delete process.env.DSH_HOME
  })
  let tools,
    route,
    close,
    stopped = false
  const agent = {
    id: 'session-1',
    session: {
      id: 'session-1',
      header: { id: 'session-1', isSeeded: false },
      snapshotEvents: () => [{ type: 'user/message', data: { source: { kind: 'user', rpcId: 'one' } } }],
    },
  }
  const ctx = {
    webServer: {
      register: (r) => {
        route = r
        return () => {
          stopped = true
        }
      },
    },
    get: (key) => (key === 'agents' ? new Map([[agent.id, agent]]) : undefined),
    effect: (fn) => {
      close = fn()
    },
    inject: (_, fn) =>
      fn({
        tools: {
          include: (p) => {
            tools = p
          },
        },
      }),
  }
  plugin.apply(ctx)
  t.after(() => close())
  let kind = 'viewer'
  const server = createServer((req, res) =>
    route.handler(req, res, { principal: { kind }, signal: new AbortController().signal }),
  )
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => server.close())
  const origin = 'http://127.0.0.1:' + server.address().port
  const base = origin + route.path + '/'
  const api = base + 'api/v1/'
  assert.equal((await fetch(base)).status, 403)
  kind = 'owner'
  for (const asset of ['', 'app.js', 'style.css']) assert.equal((await fetch(base + asset)).status, 200)
  assert.deepEqual((await (await fetch(api + 'pages')).json()).pages, [])
  const snapshot = agent.session.snapshotEvents
  agent.session.snapshotEvents = () => [
    ...snapshot(),
    ...[
      'agent-instructions',
      'runtime-context',
      'skill-catalog',
      'time-context',
      'model-selection',
      'repeat-tool-reminder',
    ].map((kind) => ({ type: 'user/message', data: { source: { kind } } })),
  ]
  const ownerEvents = agent.session.snapshotEvents
  for (const event of [
    { type: 'turn/start' },
    { type: 'user/message', data: { source: { kind: 'forward' } } },
    { type: 'user/message', data: { source: { kind: 'time-context', principal: 'visitor' } } },
  ]) {
    agent.session.snapshotEvents = () => [...ownerEvents(), event]
    assert.equal(tools.get('world_tree_draft', agent), undefined)
  }
  agent.session.snapshotEvents = () => [
    {
      type: 'agent/inbox/spliced',
      data: { target: 'next-turn', start: 0, inserted: [{ source: { kind: 'user', rpcId: 'two' } }] },
    },
    { type: 'turn/start' },
  ]
  const listed = tools.get('world_tree_draft', agent)
  assert.ok(listed)
  await assert.rejects(listed.execute({}, { agent }), { status: 403 })
  agent.session.snapshotEvents = ownerEvents
  const draft = tools.get('world_tree_draft', agent)
  await assert.rejects(draft.execute({}, {}), { status: 403 })
  const { text } = await draft.execute({ id: 'policy', version: 0, body: '# Example' }, { agent })
  const token = JSON.parse(text).token
  const post = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'publish', token }),
  }
  assert.equal((await fetch(api + 'transition', post)).status, 403)
  post.headers.origin = 'http://localhost:1'
  assert.equal((await fetch(api + 'transition', post)).status, 403)
  post.headers.origin = origin
  assert.equal((await fetch(api + 'transition', post)).status, 200)
  close()
  assert.ok(stopped)
  await assert.rejects(draft.execute({}, { agent }), { status: 403 })
  plugin.apply(ctx)
  const read = tools.get('world_tree_read', agent)
  assert.equal(JSON.parse((await read.execute({ id: 'policy' }, { agent })).text).body, '# Example')
  assert.equal(
    JSON.parse(
      (await tools.get('world_tree_search', agent).execute({ query: 'Example' }, { agent })).text,
    )[0].id,
    'policy',
  )
  const grant = async (mode) =>
    fetch(base + 'api/v2/libraries/default/grant', {
      ...post,
      body: JSON.stringify({ actor: agent.id, mode }),
    })
  assert.equal((await grant('auto')).status, 200)
  const evidence = JSON.parse(
    (await tools.get('world_tree_evidence', agent).execute({ query: 'Example' }, { agent })).text,
  )[0].ref
  const command = tools.get('world_tree_apply', agent)
  const input = {
    idempotencyKey: 'a',
    reason: 'from example',
    evidence: [evidence],
    changes: [{ op: 'create', slug: 'agent-page', expected: 0, body: '[[policy]]' }],
  }
  const receipt = JSON.parse((await command.execute(input, { agent })).text)
  assert.equal(receipt.actor, agent.id)
  await tools
    .get('world_tree_revert', agent)
    .execute({ idempotencyKey: 'b', operationId: receipt.operationId, reason: 'undo' }, { agent })
  assert.equal((await fetch(api + 'page?id=agent-page')).status, 404)
  assert.equal((await grant('off')).status, 200)
  await assert.rejects(command.execute(input, { agent }), { status: 403 })
  await assert.rejects(read.execute({ id: 'policy' }, { agent }), { status: 403 })
  agent.session.header.origin = 'remote'
  assert.equal(tools.getAll(agent).length, 0)
  await assert.rejects(read.execute({ id: 'policy' }, { agent }), { status: 403 })
})

test('managed model is optional, refuses untrusted paths and does not launch after close', async () => {
  const { managed } = await import('../dist/src/managed.js')
  const { writeFileSync } = await import('node:fs')
  const root = mkdtempSync(join(tmpdir(), 'world-tree-model-'))
  const path = join(root, 'llama.local.json'),
    weights = join(root, 'test.gguf')
  assert.equal(managed(path), null)
  writeFileSync(weights, '')
  writeFileSync(path, JSON.stringify({ binary: process.execPath, weights }))
  assert.throws(() => managed(path))
  const binary = join(root, 'llama-server')
  writeFileSync(binary, '')
  writeFileSync(path, JSON.stringify({ binary, weights }))
  const model = managed(path)
  model.close()
  await assert.rejects(model.request({}), /已停止/)
})
