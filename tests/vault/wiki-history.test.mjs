import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import childProcess from 'node:child_process'
import { openHistory } from '../../src/vault/wiki/history.mjs'

const windows = { skip: process.platform !== 'win32' }
const page = "文档 & O'Neil 💡.md"
const before = '\ufeff---\r\nextra: 好的\r\n---\n# 原稿\r\n旧句\r\n## 下一节\n其他'
const after = before.replace('旧句', '新句')
const request = { path: page, before, after, operationId: 'edit-1', requestHash: 'h1',
  actor: 'agent', kind: 'update', source: 'ref-1', reason: '订正' }

function fixture(t, initial = before, guard) {
  const home = fs.mkdtempSync(join(os.tmpdir(), 'wiki-history-'))
  const dir = join(home, 'private')
  const vault = join(home, 'vault')
  fs.mkdirSync(vault)
  const resolveFile = path => join(vault, path)
  const file = resolveFile(page)
  if (initial !== null) fs.writeFileSync(file, initial)
  function open(validateRevert) {
    const log = openHistory({ dir, resolveFile, guard, validateRevert })
    t.after(() => log.close())
    return log
  }
  return { dir, vault, file, open, text: () => fs.readFileSync(file, 'utf8') }
}

test('exclusive creation, quarantine and restoration never overwrite an occupant', t => {
  const f = fixture(t, null)
  const h = f.open()
  const create = h.commit({ path: page, kind: 'create', before: null, after })
  assert.equal(create.status, 'committed')
  assert.equal(f.text(), after)
  assert.throws(() => h.commit({ path: page, before: null, after }), { code: 'exists' })
  fs.writeFileSync(f.file, '人后来改过')
  assert.equal(h.diff(create).conflict, true)
  assert.throws(() => h.revert(create), { code: 'conflict' })
  assert.equal(f.text(), '人后来改过')
  fs.writeFileSync(f.file, after)
  assert.equal(h.diff(create).preview, null)
  const undo = h.revert(create)
  assert.equal(undo.removed, true)
  assert.equal(undo.afterHash, null)
  assert.deepEqual(fs.readdirSync(f.vault), [])
  const backup = fs.readdirSync(f.dir).find(name => name.endsWith('.bak'))
  assert.equal(fs.readFileSync(join(f.dir, backup), 'utf8'), after)
  h.close()
  const restarted = f.open()
  fs.writeFileSync(f.file, '占用恢复位置')
  assert.throws(() => restarted.revert(undo), { code: 'conflict' })
  assert.equal(f.text(), '占用恢复位置')
  fs.renameSync(f.file, join(f.vault, '其他.md'))
  assert.equal(restarted.revert(undo).status, 'committed')
  assert.equal(f.text(), after)
  assert.throws(() => restarted.revert(create), { code: 'conflict' })
  assert.deepEqual(restarted.history().items.map(item => item.kind), ['revert', 'revert', 'create'])
})

test('a different file with the exact bytes of the created page is not quarantined', t => {
  const f = fixture(t, null)
  const h = f.open()
  const created = h.commit({ path: page, before: null, after })
  fs.renameSync(f.file, join(f.vault, 'renamed.md'))
  fs.writeFileSync(f.file, after)
  assert.equal(h.diff(created).conflict, true)
  assert.throws(() => h.revert(created), { code: 'conflict' })
  assert.equal(f.text(), after)
})

test('exact receipts, hashes, scoped metadata and a restart before undo', windows, t => {
  const f = fixture(t)
  const h = f.open()
  assert.equal(h.receipt(request), null)
  const saved = h.commit(request)
  assert.equal(saved.status, 'committed')
  assert.equal(saved.afterHash, createHash('sha256').update(after).digest('hex'))
  assert.deepEqual(h.commit(request), saved)
  assert.deepEqual(h.receipt(request), saved)
  assert.throws(() => h.commit({ ...request, requestHash: 'other', after: '其他' }), { code: 'conflict' })
  assert.throws(() => h.commit({ ...request, after: '其他' }), { code: 'conflict' })
  assert.deepEqual(fs.readFileSync(f.file), Buffer.from(after))
  assert.deepEqual(h.history({ path: 'elsewhere.md' }), { items: [] })
  const [item] = h.history({ path: page }).items
  assert.equal(item.actor, 'agent')
  assert.equal(item.source, 'ref-1')
  assert.equal(item.reason, '订正')
  assert.equal('after' in item, false)
  h.close()
  const log = f.open()
  assert.deepEqual(log.diff(saved), { before, after, current: after, path: page, preview: before, conflict: false })
  const undo = log.revert(saved)
  assert.notEqual(undo.operationId, saved.operationId)
  assert.deepEqual(log.revert(saved), undo)
  assert.deepEqual(fs.readFileSync(f.file), Buffer.from(before))
  assert.equal(log.receipt(request).afterHash, saved.afterHash)
  assert.equal(log.history().items.length, 2)
  assert.deepEqual(fs.readdirSync(f.vault), [page])
})

test('undo compares frontmatter identity even when the path and inode never changed', windows, t => {
  const old = before.replace('extra: 好的', 'id: first')
  const next = old.replace('旧句', '新句')
  const f = fixture(t, old)
  const h = f.open()
  const saved = h.commit({ path: page, before: old, after: next })
  for (const id of ['id: second', 'title: other', 'id: [first]', 'id: first\nid: second', 'id: [']) {
    const current = next.replace('id: first', id)
    fs.writeFileSync(f.file, current)
    assert.deepEqual(h.diff(saved), { path: page, before: old, after: next, current, conflict: true, preview: null })
    assert.throws(() => h.revert(saved), { code: 'conflict' })
    assert.equal(f.text(), current)
  }
  // Atomic saves by an editor may replace the inode of an identified page.
  fs.renameSync(f.file, join(f.vault, 'earlier.md'))
  fs.writeFileSync(f.file, next.replace('其他', '人的后续编辑'))
  h.revert(saved)
  assert.equal(f.text(), old.replace('其他', '人的后续编辑'))
})

test('an unidentified page requires the original file identity for undo', windows, t => {
  const f = fixture(t)
  const h = f.open()
  const saved = h.commit(request)
  fs.writeFileSync(f.file, after.replace('extra: 好的', 'id: someone-else'))
  assert.equal(h.diff(saved).conflict, true)
  fs.renameSync(f.file, join(f.vault, 'earlier.md'))
  for (const text of [after, after.replace('其他', '别人的文档')]) {
    fs.writeFileSync(f.file, text)
    assert.equal(h.diff(saved).conflict, true)
    assert.throws(() => h.revert(saved), { code: 'conflict' })
    assert.equal(f.text(), text)
  }
})

test('a line moved across a unique heading cannot be reversed in its new section', windows, t => {
  const old = '# A\nold\n# B\nother'
  const next = '# A\nnew\n# B\nother'
  const current = '# A\n# B\nnew'
  const f = fixture(t, old)
  const h = f.open()
  const saved = h.commit({ path: page, before: old, after: next })
  fs.writeFileSync(f.file, current)
  assert.deepEqual(h.diff(saved), { path: page, before: old, after: next, current, conflict: true, preview: null })
  assert.throws(() => h.revert(saved), { code: 'conflict' })
  assert.equal(f.text(), current)
})

test('undo validates the preview and rechecks its exact file identity before committing', windows, t => {
  const f = fixture(t)
  let check = 'deny'
  const h = f.open((path, preview) => {
    assert.equal(path, page)
    assert.equal(preview, before)
    if (check === 'deny') throw Object.assign(new Error(), { code: 'ambiguous' })
    fs.renameSync(f.file, join(f.vault, 'earlier.md'))
    fs.writeFileSync(f.file, after)
  })
  const saved = h.commit(request)
  assert.throws(() => h.revert(saved), { code: 'ambiguous' })
  check = 'swap'
  assert.throws(() => h.revert(saved), { code: 'conflict' })
  assert.equal(h.history().items.length, 1)
  assert.equal(f.text(), after)
})

test('undo retains unrelated edits, refuses an overlapping sentence, and preserves every line ending', windows, t => {
  const f = fixture(t)
  const h = f.open()
  const saved = h.commit(request)
  const current = after.replace('新句', '人在同一句修改')
  fs.writeFileSync(f.file, current)
  assert.deepEqual(h.diff(saved), { before, after, current, path: page, preview: null, conflict: true })
  assert.throws(() => h.revert(saved), { code: 'conflict' })
  assert.equal(f.text(), current)
  const elsewhere = text => text.replace('好的', '补充').replace('其他', '其他\n新增 🙂')
  fs.writeFileSync(f.file, elsewhere(after))
  assert.equal(h.diff(saved).preview, elsewhere(before))
  h.revert(saved)
  assert.deepEqual(fs.readFileSync(f.file), Buffer.from(elsewhere(before)))
})

test('undo append in an unterminated file leaves the subsequent paragraph intact', windows, t => {
  const f = fixture(t, '标题')
  const h = f.open()
  const saved = h.commit({ path: page, before: '标题', after: '标题\r\n新增' })
  fs.writeFileSync(f.file, '标题\r\n新增\n后续')
  h.revert(saved)
  assert.equal(f.text(), '标题\n后续')
})

test('identical headings do not redirect undo to a later occurrence', windows, t => {
  const old = '# 文档\n## 同名\n原文\n## 同名\n相同\n'
  const next = old.replace('原文', '相同')
  const f = fixture(t, old)
  const h = f.open()
  const saved = h.commit({ path: page, before: old, after: next })
  fs.writeFileSync(f.file, next.replace(/相同\n$/, '人后来改的\n'))
  assert.equal(h.diff(saved).preview, old.replace('相同', '人后来改的'))
  fs.writeFileSync(f.file, '# 文档\n## 同名\n相同\n')
  assert.equal(h.diff(saved).conflict, true)
  assert.throws(() => h.revert(saved), { code: 'conflict' })
  assert.equal(f.text(), '# 文档\n## 同名\n相同\n')
})

test('adjacent duplicate lines with an ambiguous deletion cannot be undone automatically', windows, t => {
  const f = fixture(t, '# 页\n旧\n相同')
  const h = f.open()
  const saved = h.commit({ path: page, before: f.text(), after: '# 页\n相同\n相同' })
  fs.writeFileSync(f.file, '# 页\n相同')
  assert.throws(() => h.revert(saved), { code: 'conflict' })
  assert.equal(f.text(), '# 页\n相同')
})

test('history never returns a newly private external edit', windows, t => {
  const f = fixture(t)
  const h = f.open()
  const saved = h.commit(request)
  fs.writeFileSync(f.file, after + '\npassword: synthetic-test')
  assert.throws(() => h.diff(saved), { code: 'forbidden' })
  assert.throws(() => h.revert(saved), { code: 'forbidden' })
})

test('revocation after preparation blocks publish and leaves a recoverable not-applied record', t => {
  let authorized = true
  const f = fixture(t, before, () => {
    if (fs.readdirSync(f.vault).some(name => name.endsWith('.tmp'))) authorized = false
    return authorized
  })
  const log = f.open()
  assert.throws(() => log.commit(request), { code: 'forbidden' })
  assert.equal(f.text(), before)
  log.close()
  const fresh = openHistory({ dir: f.dir, resolveFile: () => f.file })
  t.after(() => fresh.close())
  assert.equal(fresh.history().items[0].status, 'not_applied')
  assert.deepEqual(fs.readdirSync(f.vault), [page])
})

test('reject stale, malformed, linked or unauthorized targets without changing the original', t => {
  let granted = true
  const f = fixture(t, before, () => {
    if (!granted) throw Object.assign(new Error('private root: ' + f.dir), { code: 'forbidden' })
  })
  const h = f.open()
  assert.throws(() => h.commit({ ...request, before: '旧版' }), { code: 'conflict' })
  assert.throws(() => h.commit({ ...request, after: '\ud800' }), { code: 'invalid_utf8' })
  const same = h.commit({ path: page, before, after: before })
  assert.equal(same.status, 'unchanged')
  fs.linkSync(f.file, join(f.vault, 'alias.md'))
  assert.throws(() => h.commit(request), { code: 'forbidden' })
  granted = false
  for (const method of ['history', 'receipt', 'diff', 'revert', 'commit']) {
    assert.throws(() => h[method](same), { code: 'forbidden', message: 'forbidden' })
  }
  assert.equal(f.text(), before)
  h.close()
  assert.throws(() => h.history(), { code: 'unavailable' })
})

// Change the file from another process *after* the final JS comparison.
// Keep the actual PowerShell/ReplaceFile call, including its real backup.
function beforePublish(t, fn) {
  const spawn = childProcess.spawnSync
  t.mock.method(childProcess, 'spawnSync', (exe, args, options) => {
    fn(options.env, spawn)
    return spawn(exe, args, options)
  }, { times: 1 })
}

function editor(env, spawn) {
  const code = "require('node:fs').writeFileSync(process.argv[1], '另一进程抢先保存')"
  const result = spawn(process.execPath, ['-e', code, env.WIKI_FILE], { windowsHide: true })
  assert.equal(result.status, 0)
}

test('Windows race retains the version actually overwritten and never reports success', windows, t => {
  const f = fixture(t)
  const h = f.open()
  beforePublish(t, editor)
  assert.throws(() => h.commit(request), { code: 'conflict' })
  assert.equal(h.history().items[0].status, 'conflict')
  assert.equal(f.text(), after)
  assert.deepEqual(h.diff(request), { path: page, before, after, current: after,
    displaced: '另一进程抢先保存', conflict: true, preview: null })
  assert.throws(() => h.receipt(request), { code: 'conflict' })
  assert.throws(() => h.revert(request), { code: 'conflict' })
  assert.deepEqual(fs.readdirSync(f.vault), [page])
})

test('a late hard link cannot yield success, expose linked data, or poison the next open', windows, t => {
  const f = fixture(t)
  const h = f.open()
  const linked = join(f.vault, 'linked.md')
  beforePublish(t, () => fs.linkSync(f.file, linked))
  assert.throws(() => h.commit(request), { code: 'conflict' })
  assert.equal(fs.readFileSync(linked, 'utf8'), before)
  h.close()
  const fresh = f.open()
  assert.equal(fresh.history().items[0].status, 'conflict')
  assert.throws(() => fresh.diff(request), { code: 'forbidden' })
})

test('simulated different volume verifies and transfers backup before retiring its temporary name', windows, t => {
  const f = fixture(t)
  const lstat = fs.lstatSync
  t.mock.method(fs, 'lstatSync', (file, options) => {
    const entry = lstat(file, options)
    if (file === f.dir && options?.bigint) entry.dev += 1n
    return entry
  })
  const h = f.open()
  let usedLocalBackup = false
  beforePublish(t, env => { usedLocalBackup = env.WIKI_OLD.startsWith(f.vault) && env.WIKI_OLD.endsWith('.old') })
  assert.equal(h.commit(request).status, 'committed')
  assert.ok(usedLocalBackup)
  assert.deepEqual(fs.readdirSync(f.vault), [page])
  const backup = fs.readdirSync(f.dir).find(name => name.endsWith('.bak'))
  assert.equal(fs.readFileSync(join(f.dir, backup), 'utf8'), before)
})

test('Windows racing create preserves the other process’s new page', windows, t => {
  const f = fixture(t, null)
  const h = f.open()
  beforePublish(t, editor)
  assert.throws(() => h.commit({ ...request, before: null }), { code: 'conflict' })
  assert.equal(f.text(), '另一进程抢先保存')
  assert.deepEqual(fs.readdirSync(f.vault), [page])
})

test('Windows race during revert also records the editor’s displaced bytes', windows, t => {
  const f = fixture(t)
  const h = f.open()
  const saved = h.commit(request)
  beforePublish(t, editor)
  assert.throws(() => h.revert(saved), { code: 'conflict' })
  const [undo] = h.history().items
  assert.equal(undo.kind, 'revert')
  assert.equal(h.diff(undo).displaced, '另一进程抢先保存')
})

test('Windows backup failure leaves original in place and a non-success receipt', windows, t => {
  const f = fixture(t)
  const h = f.open()
  beforePublish(t, env => { env.WIKI_OLD = join(f.dir, 'missing-parent', 'old.bak') })
  assert.throws(() => h.commit(request), { code: 'unavailable' })
  assert.equal(f.text(), before)
  assert.equal(h.history().items[0].status, 'not_applied')
  assert.throws(() => h.receipt(request), { code: 'not_applied' })
})

test('undo after a confirmed backup failure issues one fresh attempt and then replays its receipt', windows, t => {
  const f = fixture(t)
  const h = f.open()
  const saved = h.commit(request)
  beforePublish(t, env => { env.WIKI_OLD = join(f.dir, 'missing-parent', 'old.bak') })
  assert.throws(() => h.revert(saved), { code: 'unavailable' })
  assert.equal(f.text(), after)
  h.close()
  const fresh = f.open()
  const undo = fresh.revert(saved)
  assert.deepEqual(fresh.revert(saved), undo)
  assert.equal(f.text(), before)
  const items = fresh.history().items
  assert.deepEqual(items.map(item => item.status), ['committed', 'not_applied', 'committed'])
  assert.notEqual(items[0].operationId, items[1].operationId)
})

for (const when of ['before', 'after']) {
  test('process exit ' + when + ' publication reconciles once on restart', windows, t => {
    const f = fixture(t)
    const child = `
      import cp from 'node:child_process'
      import { openHistory } from '${new URL('../../src/vault/wiki/history.mjs', import.meta.url)}'
      const spawn = cp.spawnSync
      cp.spawnSync = (...args) => {
        if (process.env.MOMENT === 'before') process.exit(91)
        process.exit(spawn(...args).status === 0 ? 92 : 93)
      }
      const log = openHistory({ dir: process.env.PRIVATE, resolveFile: () => process.env.PAGE })
      log.commit(JSON.parse(process.env.REQUEST))
    `
    const edit = { ...request, after: before + '\n只追加一次' }
    const outcome = childProcess.spawnSync(process.execPath, ['--input-type=module', '-e', child], {
      windowsHide: true, encoding: 'utf8',
      env: { ...process.env, PRIVATE: f.dir, PAGE: f.file, REQUEST: JSON.stringify(edit), MOMENT: when },
    })
    assert.equal(outcome.status, when === 'before' ? 91 : 92, outcome.stderr)
    const log = f.open()
    if (when === 'before') {
      assert.throws(() => log.commit(edit), { code: 'not_applied' })
      assert.equal(f.text(), before)
    } else {
      assert.equal(log.commit(edit).status, 'committed')
      assert.equal(f.text(), edit.after)
      assert.equal(log.diff(edit).preview, before)
    }
    assert.equal(log.history().items.length, 1)
    assert.deepEqual(fs.readdirSync(f.vault), [page])
  })
}
