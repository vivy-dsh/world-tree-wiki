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
  return { home, root, spaces, db, child, parent, tools, agent, project, bind }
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
