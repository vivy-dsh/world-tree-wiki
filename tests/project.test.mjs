import { guidance } from '../dist/src/guidance.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { mkdtempSync, renameSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openSpaces } from '../dist/src/space.js'
import { provider } from '../dist/src/plugin.js'
function setup(t) {
  const home = mkdtempSync(join(tmpdir(), 'wt-project-'))
  const root = join(home, 'root')
  mkdirSync(root)
  const spaces = openSpaces(join(home, 'wt.db'))
  const db = spaces.get()
  const subject = 'subject_' + crypto.randomUUID()
  const env = process.env.DSH_SUBJECT_ID
  process.env.DSH_SUBJECT_ID = subject
  t.after(() => {
    spaces.close()
    if (env) process.env.DSH_SUBJECT_ID = env
    else delete process.env.DSH_SUBJECT_ID
  })
  const registry = new Map()
  const ctx = {
    get: (k) =>
      k === 'agents'
        ? registry
        : k === 'subagents'
          ? { rootOf: (a) => (a === child ? parent : null) }
          : k === 'workingDirectory'
            ? { get: () => root }
            : null,
  }
  const agent = (id, origin) => {
    const a = {
      id,
      ctx,
      session: {
        id,
        header: { id, origin, cwd: root, isSeeded: false },
        snapshotEvents: () => [
          { type: 'user/message', data: { source: { kind: 'user', rpcId: 'local' } } },
        ],
      },
    }
    registry.set(id, a)
    return a
  }
  const parent = agent('session-a'),
    child = agent('session-b', 'subagent')
  const tools = provider(ctx, spaces, () => true, null)
  db.save({ id: 'source', version: 0, body: '# Source' })
  db.configure('auto', parent.id)
  const bind = () => db.projects.manage({ action: 'bind', root }, subject).project
  const project = bind()
  return { ctx, subject, home, root, spaces, db, child, parent, tools, agent, project, bind }
}
test('binding persists, rejects unrelated trees, changes of directory identity, foreign subjects and stale grants', async (t) => {
  const { home, root, child, parent, tools, agent, db, project, bind } = setup(t)
  assert.equal(db.settings().grants.length, 0)
  assert.throws(() => db.configure('auto'), { status: 409 })
  const read = tools.get('world_tree_read', child)
  const get = (agent) => read.execute({ id: 'source' }, { agent })
  await get(parent)
  await get(child)
  await assert.rejects(get(agent('session-x', 'subagent')), { status: 403 })
  await assert.rejects(get({ ...child }), { status: 403 })
  const pending = get(child)
  db.projects.manage({ action: 'revoke', id: project.id })
  bind()
  await assert.rejects(pending, { status: 403 })
  await get(child)
  process.env.DSH_SUBJECT_ID = 'subject_' + crypto.randomUUID()
  await assert.rejects(get(child), { status: 403 })
  renameSync(root, join(home, 'old'))
  mkdirSync(root)
  assert.equal(db.projects.view().online, false)
  assert.deepEqual(tools.getAll(parent), [])
})
test('restored knowledge does not inherit project grants', (t) => {
  const { spaces, project, db } = setup(t)
  const backup = spaces.backup('default')
  const restored = spaces.get(spaces.create('restored', backup.id).id)
  assert.equal(restored.projects.view(), null)
  assert.equal(restored.policy().mode, 'off')
  assert.equal(db.projects.view().id, project.id)
})

test('source permissions are independent and imports identify source and revision', async (t) => {
  const { db, root, project, child, tools } = setup(t)
  const change = (enabled) =>
    db.projects.manage({ action: 'sources', kind: 'code', enabled, id: project.id })
  assert.throws(() => db.projects.map(''), { status: 403 })
  writeFileSync(join(root, 'entry.ts'), "import {b} from './b.js'\nconst x = require(dynamic)")
  writeFileSync(join(root, 'b.ts'), 'export const b=1')
  change(true)
  const tool = tools.get('world_tree_dependencies', child)
  const read = async () => JSON.parse((await tool.execute({ query: 'b.ts' }, { agent: child })).text)
  const r = await read()
  assert.equal(r.links[0].from, 'entry.ts')
  assert.equal(r.links[0].line, 1)
  assert.equal(r.links[0].digest.length, 64)
  assert.equal(r.history.length, 0)
  change(false)
  await assert.rejects(read(), { status: 403 })
})

test('project guidance protects excerpts and publishes once only at successful turn end', async (t) => {
  const { ctx, subject, parent: agent, spaces, db, project } = setup(t)
  const flow = guidance(
    ctx,
    spaces,
    () => true,
    () => subject,
  )
  const tools = provider(ctx, spaces, () => true, null, flow)
  db.save({ id: 'facts', body: '# Storage\nSQLite protects history.', version: 0 })
  const messages = [
    { source: { kind: 'user', rpcId: 'local' }, content: [{ type: 'text', text: 'SQLite' }] },
  ]
  for (const turn of [1, 2, 3]) {
    await flow.step({ agent, messages, turn }, () => {})
    assert.match(flow.hint(agent), /candidate pages/)
    assert.doesNotMatch(flow.hint(agent), /SQLite/)
    const request = {
      id: 'article',
      expected: 0,
      claims: db.topics.prepare({ query: 'SQLite', id: 'article' }),
      reason: 'test',
      idempotencyKey: 'auto' + turn,
    }
    const submit = () => tools.get('world_tree_remember', agent).execute({ request }, { agent })
    await submit()
    await assert.rejects(submit(), { status: 409 })
    if (turn === 3) db.projects.manage({ action: 'revoke', id: project.id })
    flow.onEvent(agent.session, {
      type: 'turn/end',
      data: { turn, reason: { kind: turn === 1 ? 'aborted' : 'completed' } },
    })
    assert.equal(flow.hint(agent), '')
    assert.equal(db.snapshot().byId.get('article')?.version, turn === 1 ? undefined : 1)
  }
})

test('delegated guidance requires the same live trusted project tree', async (t) => {
  const { ctx, spaces, subject, child, parent, db } = setup(t)
  const flow = guidance(
    ctx,
    spaces,
    () => true,
    () => subject,
  )
  async function send(senderSessionId, turn) {
    await flow.step(
      {
        agent: child,
        turn,
        messages: [
          {
            source: { kind: 'agent-message', form: 'relay', senderSessionId },
            content: [{ type: 'text', text: 'Source' }],
          },
        ],
      },
      () => {},
    )
  }
  await send('foreign', 1)
  assert.equal(flow.hint(child), '')
  await send(parent.id, 2)
  assert.match(flow.hint(child), /candidate pages/)
  const tools = provider(ctx, spaces, () => true, null, flow)
  const request = {
    id: 'ChildKnowledge',
    expected: 0,
    claims: db.topics.prepare({ query: 'Source', id: 'ChildKnowledge' }),
    idempotencyKey: 'post',
    reason: 'test',
  }
  await tools.get('world_tree_remember', child).execute({ request }, { agent: child })
  flow.onEvent(child.session, { type: 'turn/end', data: { turn: 2, reason: { kind: 'completed' } } })
  assert.equal(db.read(request.id).version, 1)
})

test('work tickets record each model receipt once, honor feedback and isolate reopened work', async (t) => {
  const { ctx, spaces, subject, parent, db, project } = setup(t)
  const ticket = 'todo_123456',
    root = parent.id
  let item = { id: ticket, domain: 'work', status: 'doing', version: 1 }
  const host = { get: async () => ({ item }) }
  const orig = ctx.get
  ctx.get = (k) => (k === 'assistantTodo' ? host : orig(k))
  const flow = guidance(
    ctx,
    spaces,
    () => true,
    () => subject,
  )
  const req = { ticket, root, project: project.id }
  const manage = (action, args = {}) => db.tickets.manage(host, { ...req, action, ...args })
  const view = async () => (await db.tickets.view(host)).items[0]
  await manage('link')
  const start = (turn) =>
    flow.step(
      {
        agent: parent,
        turn,
        messages: [{ source: { kind: 'user', rpcId: 'r' }, content: [{ type: 'text', text: 'Source' }] }],
      },
      () => {},
    )
  await start(1)
  assert.match(flow.hint(parent), /candidate/)
  for (let n = 0; n < 2; n++)
    await flow.onEvent(parent.session, {
      seq: 12,
      type: 'assistant/message',
      data: { usage: { inputTokens: 17, outputTokens: 9 } },
    })
  const old = await view()
  assert.equal(old.cycles[0].input, 17)
  assert.equal(old.pages[0].id, 'source')
  await manage('feedback', { cycle: 1, id: 'source', revision: 1, value: 'wrong' })
  await start(2)
  assert.equal(flow.hint(parent), '')
  item = { ...item, status: 'done', version: 2 }
  assert.equal((await view()).open, false)
  item = { ...item, status: 'doing', version: 3 }
  await start(3)
  assert.match(flow.hint(parent), /candidate/)
  assert.equal((await view()).cycle, 2)
  assert.equal((await view()).cycles[0].input, 0)
  await assert.rejects(manage('unlink', { cycle: 1 }), { status: 409 })
  db.save({ id: 'source', version: 1, body: '# New' })
  assert.equal((await view()).pages.length, 0)
  db.projects.manage({ action: 'revoke', id: project.id })
  assert.equal(await db.tickets.view(host), null)
})
