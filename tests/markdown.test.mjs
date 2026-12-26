import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, renameSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openSpaces } from '../src/space.ts'

function setup(t) {
  const temp = () => mkdtempSync(join(tmpdir(), 'worldtree26-'))
  const file = join(temp(), 'old.sqlite'),
    root = temp(),
    path = join(root, 'Guide.md')
  writeFileSync(path, '# Deploy\n\nport8080 [[memo]]')
  let spaces = openSpaces(file)
  spaces.get().save({ id: 'memo', body: '[[Guide]]', version: 0 })
  spaces.close()
  spaces = openSpaces(file)
  t.after(() => spaces.close())
  const db = spaces.get(),
    files = db.files
  const [m] = files.manage({ action: 'bind', root })
  const doc = db.search('port8080')[0]
  assert.equal(doc.storage, 'markdown')
  return { file, spaces, root, path, db, files, m, doc }
}
test('links, CAS evidence, moved identity, offline, restore without grants', (t) => {
  const { db, files, root, path, doc, spaces, m } = setup(t)
  assert.deepEqual(db.read('memo').edges, [doc.id])
  assert.deepEqual(db.read(doc.id).edges, ['memo'])
  const ref = db.evidence('port8080')[0].ref
  assert.match(db.resolve(ref).text, /8080/)
  writeFileSync(path, 'port8081')
  assert.throws(() => db.resolve(ref))
  assert.equal(db.search('port8081')[0].version, 2)
  renameSync(path, join(root, 'Next.md'))
  assert.equal(db.search('port8081')[0].id, doc.id)
  const clone = spaces.get(spaces.create('restore', spaces.backup('default').id).id)
  assert.equal(clone.search('port8081').length, 0)
  renameSync(root, root + '-offline')
  assert.equal(db.search('port8081').length, 0)
  assert.equal(files.list()[0].state, 'offline')
  renameSync(root + '-offline', root)
  assert.equal(db.search('port8081')[0].id, doc.id)
  files.manage({ action: 'detach', id: m.id })
  assert.equal(db.search('port8081').length, 0)
})
test('directory capability, CAS, write, rollback, delete and create', (t) => {
  const { files, path, m, doc } = setup(t)
  const req = {
    action: 'write',
    mountId: m.id,
    id: doc.id,
    version: 1,
    body: 'new text',
    reason: 'verify',
  }
  assert.throws(() => files.mutate(req))
  files.manage({ action: 'policy', id: m.id, access: 'write', strategy: 'manual' })
  const r = files.mutate(req, 'test-agent')
  assert.equal(readFileSync(path, 'utf8'), 'new text')
  assert.throws(() => files.mutate(req))
  files.mutate({ action: 'revert', mountId: m.id, operationId: r.operationId })
  assert.match(readFileSync(path, 'utf8'), /port8080/)
  const c = files.mutate({ ...req, id: undefined, version: 0, path: 'new.md' })
  const d = files.mutate({ ...req, id: c.id, action: 'delete' })
  assert.ok(!existsSync(join(m.root, 'new.md')))
  files.mutate({ action: 'revert', mountId: m.id, operationId: d.operationId })
  assert.throws(() => files.mutate({ ...req, id: undefined, version: 0, path: '../bad.md' }))
  files.manage({ action: 'revoke', id: m.id })
  assert.throws(() => files.mutate({ ...req, action: 'history' }))
})
test('relative links use their own folder, reject traversal, and refresh after edits', (t) => {
  const { db, root, doc } = setup(t)
  mkdirSync(join(root, 'sub'))
  writeFileSync(
    join(root, 'sub', 'Guide.md'),
    '# OtherGuide\n[read](../A%20B.md#part) [ignored](../../Guide.md)',
  )
  writeFileSync(join(root, 'A B.md'), '# Destination\nUniqueTarget884')
  const target = db.search('UniqueTarget884')[0]
  const sub = db.search('OtherGuide')[0]
  assert.deepEqual(db.read(sub.id).edges, [target.id])
  assert.notEqual(sub.id, doc.id)
  assert.equal(db.search('UniqueTarget888').length, 0)
  writeFileSync(join(root, 'A B.md'), '# Destination\nUniqueTarget888')
  assert.equal(db.search('UniqueTarget888')[0].id, target.id)
  assert.equal(db.search('UniqueTarget884').length, 0)
})
