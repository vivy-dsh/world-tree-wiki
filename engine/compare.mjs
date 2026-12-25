import { execFileSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import assert from 'node:assert/strict'
import { writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { passages } from '../src/kernel.ts'
import { corpus } from '../tests/corpus.mjs'
const hashes = []
let bad = 0
const docs = 'engine/weknora/website-docs/'
const rows = corpus(Number(process.argv[2] || 48))
if (process.argv[2])
  for (const f of readdirSync(docs, { recursive: true })
    .filter((f) => f.endsWith('.md'))
    .sort()
    .slice(0, 45)) {
    rows.push({ body: readFileSync(docs + f, 'utf8'), query: 'Wiki', file: f })
  }
for (const [i, row] of rows.entries()) {
  const go = JSON.parse(
    execFileSync('./engine/.build/passages' + (process.platform === 'win32' ? '.exe' : ''), {
      input: JSON.stringify(row),
      windowsHide: true,
    }),
  )
  const ts = await passages(row.body, row.query, row.check, row)
  hashes.push(
    createHash('sha256')
      .update(
        JSON.stringify(go, (k, v) =>
          v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b, 'en')))
            : v,
        ),
      )
      .digest('hex'),
  )
  try {
    assert.deepEqual(ts, go)
  } catch (e) {
    if (++bad <= 4) {
      console.log(i, row.file, go.strategy, ts.strategy)
      const k = go.passages?.findIndex((c, j) => !isDeepStrictEqual(c, ts.passages[j]))
      for (const v of [go, ts]) {
        const p = v.passages?.[k]
        console.log(k, p?.start, p?.end, p?.header, JSON.stringify(p?.text?.slice(0, 25)), v.matches ?? v)
      }
    }
  }
}
console.log({ cases: hashes.length, bad })
if (bad) process.exitCode = 1
else if (!process.argv[2]) writeFileSync('tests/oracle.json', JSON.stringify(hashes, null, 2) + '\n')
