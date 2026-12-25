import { corpus } from './corpus.mjs'
import { passages } from '../src/kernel.ts'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Go oracle: all passage fields, quality, similarity and selected strategy', async () => {
  const hashes = JSON.parse(readFileSync(new URL('oracle.json', import.meta.url)))
  assert.equal(hashes.length, corpus().length)
  for (const [i, row] of corpus().entries()) {
    const result = await passages(row.body, row.query, row.check, row)
    const json = JSON.stringify(result, (k, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b, 'en')))
        : v,
    )
    assert.equal(createHash('sha256').update(json).digest('hex'), hashes[i], 'case ' + i)
  }
})
