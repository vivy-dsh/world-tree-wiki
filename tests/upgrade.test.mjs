import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openLibrary } from '../src/library.ts'
import fixture from './fixtures/v02.json' with { type: 'json' }
test('0.2.0 release fixture preserves drafts, publications, original order and archive after backup restore', () => {
  const dir = mkdtempSync(join(tmpdir(), 'world-upgrade-')),
    file = join(dir, 'old.db'),
    copy = join(dir, 'copy.db')
  const db = new DatabaseSync(file)
  db.exec(fixture.schema)
  for (const [name, rows] of fixture.rows)
    for (const row of rows)
      db.prepare(
        'INSERT INTO ' +
          name +
          ' VALUES(' +
          Object.keys(row)
            .map(() => '?')
            .join(',') +
          ')',
      ).run(...Object.values(row))
  db.prepare('VACUUM INTO ?').run(copy)
  db.close()
  for (const path of [copy, file]) {
    const lib = openLibrary(path, false)
    assert.deepEqual(lib.original('plan', 2).sources, ['第一份🌲', '第二份'])
    assert.equal(lib.maintenance().archived[0].id, 'old')
    assert.equal(lib.getDraft(fixture.rows.find((r) => r[0] === 'drafts')[1][0].token).body, '未发布')
    assert.equal(
      lib.transition({
        action: 'publish',
        token: fixture.rows.find((r) => r[0] === 'publications')[1][0].receipt,
      }).version,
      1,
    )
    assert.equal(lib.read('plan', 1).body, '# 计划\n[[old]]')
    lib.close()
    const check = new DatabaseSync(path)
    assert.equal(check.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
    check.close()
  }
})
