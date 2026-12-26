import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { openSpaces } from '../dist/src/space.js'

import { apply } from '../dist/src/plugin.js'
const base = resolve(process.argv[2] ?? '../diva-dsh/deepseek-harness/packages')
const dir = join(base, 'subagent/subagent')
const req = createRequire(join(dir, 'package.json'))
const load = (name) => import(pathToFileURL(req.resolve('@deepseek-ai/' + name)))
const file = (name) => import(pathToFileURL(join(base, name)))
const { Context } = await load('cordis'),
  { default: Loop } = await load('dsh-agent-loop')
const { mountAgentLoopTestDependencies } = await load('dsh-agent-loop-testkit')

const { mountWorkingDirectoryFixture } = await file(
  'subagent/subagent/tests/working-directory-fixture.ts',
)
const { MockAdapter, textResponse, toolCallResponse } = await file(
  'core/agent-loop/tests/mock-adapter.ts',
)
const ctx = new Context()

const { createUserMessage } = await load('dsh-llm')
const home = (process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'tree-turn-')))
const subject = (process.env.DSH_SUBJECT_ID = 'subject_' + crypto.randomUUID())
const spaces = openSpaces(join(home, 'world-tree', 'world-tree.sqlite'), false)
try {
  const db = spaces.get()
  db.save({ id: 'guide', body: '# Storage\nSQLite keeps versions.', version: 0 })
  db.projects.manage({ action: 'bind', root: process.cwd() }, subject)
  const request = {
    id: 'Rules',
    claims: db.topics.prepare({ query: 'SQLite', id: 'Rules' }),
    reason: 'verified',
    idempotencyKey: 'fixture',
    expected: 0,
  }
  await mountAgentLoopTestDependencies(ctx)
  await ctx.plugin(Loop, {})
  await mountWorkingDirectoryFixture(ctx)
  const adapter = new MockAdapter([
    toolCallResponse('save', 'world_tree_remember', { request }),
    textResponse('ok'),
  ])
  ctx.llm.registerAdapter(['mock'], adapter)
  ctx.provide('webServer', { register: () => () => {} })
  const { createAssistantTodo } = await import(
    pathToFileURL(resolve(base, '../../plugins/dsh-assistant/todo/index.js'))
  )
  const board = createAssistantTodo({ root: home })
  const { item } = await board.upsert({
    domain: 'work',
    goalId: 'goal_123456abcdef',
    lane: 'agent',
    title: 'W3 fixture',
  })
  assert.ok(item)
  ctx.provide('assistantTodo', board)
  await db.tickets.manage(board, {
    action: 'link',
    project: db.projects.view().id,
    root: 'tree-turn',
    ticket: item.id,
  })
  await ctx.plugin(apply)
  const agent = await ctx.agentLoop.create(
    'tree-turn',
    { provider: 'mock', model: 'mock' },
    { cwd: process.cwd() },
  )
  const idle = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('idle timeout')), 9500)
    ctx.on('agent/status', ({ agent: a, status }) => {
      if (a === agent && status === 'idle') {
        clearTimeout(timer)
        resolve()
      }
    })
  })
  agent.followup(
    createUserMessage({
      content: [{ type: 'text', text: 'SQLite' }],
      source: { kind: 'user', rpcId: 'local' },
    }),
  )
  await idle
  const summary = (await db.tickets.view(board)).items[0]
  console.log('board receipts', summary.cycles[0])
  assert.equal(summary.cycles[0].calls, 2)
  assert.equal(summary.pages[0].id, 'guide')
  const done = await board.move({ id: item.id, status: 'done', expectedVersion: item.version })
  assert.equal((await db.tickets.view(board)).items[0].open, false)
  await board.move({ id: item.id, status: 'doing', expectedVersion: done.item.version })
  assert.equal((await db.tickets.view(board)).items[0].cycle, 2)
  const events = agent.session.snapshotEvents()
  console.log(
    'turn',
    adapter.requests.length,
    db.settings().events.map((e) => e.action),
    events.filter((x) => x.type === 'tool/result').map((x) => JSON.stringify(x.data).slice(0, 270)),
  )
  assert.ok(
    events.some((e) => e.type === 'user/message' && JSON.stringify(e.data).includes('candidate pages')),
  )
  assert.equal(db.read('Rules').meta.claims.length, 1)
  console.log('DSH runtime context, tool and turn publication passed')
} finally {
  await ctx.fiber.dispose()
  spaces.close()
}
