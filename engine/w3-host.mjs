import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { openSpaces } from '../dist/src/space.js'
import { managed } from '../dist/src/managed.js'
import { provider } from '../dist/src/plugin.js'
const base = resolve(process.argv[2] ?? '../diva-dsh/deepseek-harness/packages')
const dir = join(base, 'subagent/subagent')
const req = createRequire(join(dir, 'package.json'))
const load = (name) => import(pathToFileURL(req.resolve('@deepseek-ai/' + name)))
const file = (name) => import(pathToFileURL(join(base, name)))
const { Context } = await load('cordis'),
  { default: Loop } = await load('dsh-agent-loop')
const { mountAgentLoopTestDependencies } = await load('dsh-agent-loop-testkit')
const { default: Subs } = await file('subagent/subagent/lib/index.js')
const spawn = await file('subagent/subagent-spawn-in-process/lib/index.js')
const { mountWorkingDirectoryFixture } = await file(
  'subagent/subagent/tests/working-directory-fixture.ts',
)
const { MockAdapter } = await file('core/agent-loop/tests/mock-adapter.ts')
const ctx = new Context()
const model = process.env.WORLD_TREE_LIVE_CONFIG ? managed(process.env.WORLD_TREE_LIVE_CONFIG) : null
async function decide(agent, source) {
  if (!model) return '# Decision\n\n' + agent.id
  const response = await model.request({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      model: model.name,
      temperature: 0,
      max_tokens: 128,
      messages: [
        {
          role: 'user',
          content:
            'You are ' +
            agent.id +
            '. Choose world_tree_apply to publish the exact sentence naming the required database or skip if unsupported. Source: ' +
            source +
            ' Copy the sentence after # Policy VERBATIM into body, including the name of the database. Return JSON with keys action and body.',
        },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'decision',
          strict: true,
          schema: {
            type: 'object',
            properties: {
              action: { type: 'string', enum: ['world_tree_apply', 'skip'] },
              body: { type: 'string' },
            },
            required: ['action', 'body'],
            additionalProperties: false,
          },
        },
      },
    }),
  })
  const reply = await response.json()
  const result = JSON.parse(reply.choices[0].message.content)
  console.log(model.name, result.action, reply.usage.total_tokens)
  assert.equal(result.action, 'world_tree_apply')
  assert.match(result.body, /sqlite/i)
  return '# Decision\n\n' + result.body
}
const spaces = openSpaces(join(mkdtempSync(join(tmpdir(), 'wt-w3-')), 'library.sqlite'))
const db = spaces.get()
process.env.DSH_SUBJECT_ID = 'subject_' + crypto.randomUUID()
try {
  await mountAgentLoopTestDependencies(ctx)
  await ctx.plugin(Loop, {})
  await mountWorkingDirectoryFixture(ctx)
  await ctx.plugin(Subs)
  await ctx.plugin(spawn, { providerName: 'spawn' })
  ctx.llm.registerAdapter(['mock'], new MockAdapter(['hang']))
  const parent = await ctx.agentLoop.create(
    'session-main',
    { provider: 'mock', model: 'mock' },
    { cwd: process.cwd() },
  )
  parent.session.append(
    'user/message',
    { source: { kind: 'user', rpcId: 'local' }, content: [{ type: 'text', text: 'project' }] },
    { surfaceOp: 'append' },
  )
  const controller = new AbortController()
  const activation = await ctx.subagents.startActivation({
    provider: 'spawn',
    label: 'w3',
    parent,
    prompt: [{ type: 'text', text: 'verify project' }],
    signal: controller.signal,
    delivery: 'caller',
  })
  const child = ctx.agents.get(activation.childId)

  try {
    console.log(
      'runtime',
      parent.session.header.isSeeded,
      child?.session.header.isSeeded,
      child?.session.header.origin,
      ctx.subagents.rootOf(child) === parent,
    )
    const tools = provider(ctx, spaces, () => true, null)
    db.save({ id: 'source', version: 0, body: '# Policy\n\nUse SQLite.' })
    const { project } = db.projects.manage(
      { action: 'bind', root: process.cwd() },
      process.env.DSH_SUBJECT_ID,
    )
    const call = async (agent, name, input) => {
      const t = tools.get('world_tree_' + name, agent)
      assert.ok(t, 'missing ' + name + ' for ' + agent.id)
      return JSON.parse((await t.execute(input, { agent })).text)
    }
    const evidence = (await call(parent, 'evidence', { query: 'SQLite' }))[0].ref
    const edit = (agent, expected, id, body) =>
      call(agent, 'apply', {
        reason: 'W3 integration',
        evidence: [evidence],
        idempotencyKey: id,
        changes: [
          {
            op: expected ? 'update' : 'create',
            ...(expected ? { pageId: 'decision' } : { slug: 'decision' }),
            body,
            expected,
          },
        ],
      })
    const body = await decide(parent, (await call(parent, 'read', { id: 'source' })).body)
    const next = (await decide(child, (await call(child, 'read', { id: 'source' })).body)) + '\n\nChild'
    const first = await edit(parent, 0, 'one', body)
    const second = await edit(child, 1, 'two', next)
    assert.equal(second.actor, child.id)
    assert.equal(second.rootAgent, parent.id)
    assert.equal((await edit(child, 1, 'two', next)).operationId, second.operationId)
    await assert.rejects(edit(parent, 1, 'three', 'Stale'), { status: 409 })
    await edit(parent, 2, 'four', '# Decision\n\nBoth')
    await assert.rejects(
      call(child, 'revert', {
        operationId: first.operationId,
        reason: 'stale',
        idempotencyKey: 'rollback',
      }),
      { status: 409 },
    )
    const race = await Promise.allSettled([
      edit(parent, 3, 'parent-race', '# Parent'),
      edit(child, 3, 'child-race', '# Child'),
    ])
    assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal(race.find((r) => r.status === 'rejected').reason.status, 409)
    const winner = race.find((r) => r.status === 'fulfilled').value
    const inverse = await call(winner.actor === child.id ? parent : child, 'revert', {
      operationId: winner.operationId,
      reason: 'peer rollback',
      idempotencyKey: 'peer-revert',
    })
    assert.notEqual(inverse.actor, winner.actor)
    assert.match(db.read('decision').body, /Both/)
    console.log('concurrent write, peer rollback passed')
    if (model) {
      for (const [id, body] of [
        ['old-rule', 'Effective 2025-06-01 desktop timeout is 30 minutes.'],
        ['new-rule', 'Effective 2026-08-01 desktop timeout is 15 minutes.'],
      ])
        db.save({ id, version: 0, body })
      const claims = db.topics.prepare({ query: 'timeout', id: 'Timeout' })
      assert.equal(claims.length, 2)
      const assess = async (agent, date, expected) => {
        // Fixture dates are explicit. Only show already effective evidence to the model.
        const available = claims
          .map((c, i) => ({ i, quote: c.quote }))
          .filter((c) => c.quote.split(' ')[1] <= date)
        const res = await model.request({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(120000),
          body: JSON.stringify({
            model: model.name,
            temperature: 0,
            max_tokens: 120,
            messages: [
              {
                role: 'user',
                content:
                  'Select the most recent desktop rule effective by ' +
                  date +
                  '. The sources are numbered from zero. Return index, from (the selected effective date in YYYY-MM-DD), and a short reason. ' +
                  available.map(({ i, quote }) => i + ': ' + quote).join('\n'),
              },
            ],
            response_format: {
              type: 'json_schema',
              json_schema: {
                name: 'ruling',
                strict: true,
                schema: {
                  type: 'object',
                  properties: {
                    index: { type: 'integer', enum: available.map((c) => c.i) },
                    from: { type: 'string', maxLength: 10 },
                    reason: { type: 'string', maxLength: 95 },
                  },
                  required: ['index', 'from', 'reason'],
                  additionalProperties: false,
                },
              },
            },
          }),
        })
        const reply = await res.json()
        const { index, from, reason } = JSON.parse(reply.choices[0].message.content)
        console.log('adjudication', date, index, from, reply.usage.total_tokens)
        assert.ok(claims[index].quote.includes(from) && from.length === 10 && from <= date)
        await call(agent, 'topic', {
          request: {
            id: 'Timeout',
            claims,
            decision: { scope: 'desktop', index, from },
            expected,
            reason,
            idempotencyKey: 'rule-' + date,
          },
        })
      }
      await assess(parent, '2025-12-01', 0)
      await assess(child, '2026-12-01', 1)
      for (const [at, value] of [
        ['2025-12-01', '30 minutes'],
        ['2026-12-01', '15 minutes'],
      ]) {
        const result = await call(parent, 'timeline', { request: { id: 'Timeout', at } })
        assert.ok(result.current[0]?.selected.quote.includes(value))
      }
      console.log('model temporal decisions passed')
    }
    const read = tools.get('world_tree_read', child)
    await ctx.workingDirectory.set(child, tmpdir())
    await assert.rejects(read.execute({ id: 'decision' }, { agent: child }), { status: 403 })
    await ctx.workingDirectory.set(child, process.cwd())
    db.projects.manage({ action: 'revoke', id: project.id })
    await assert.rejects(read.execute({ id: 'decision' }, { agent: child }), { status: 403 })
    assert.equal(tools.getAll(parent).length, 0)
    console.log('DSH project checks passed')
  } finally {
    controller.abort()
    await activation.dispose?.()
  }
} finally {
  model?.close()
  spaces.close()
  await ctx.fiber.dispose()
}
