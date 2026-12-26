// Public audit: strip document text but retain evidence fingerprints and costs.
import fs from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const { RUN29 } = process.env
const read = (f) => JSON.parse(fs.readFileSync(join(RUN29, f), 'utf8'))
const hash = (s) => createHash('sha256').update(s).digest('hex')
for (const p of ['semver', 'diff', 'validator']) {
  const { rows, snapshot } = read(p + '.json')
  const clean = rows.map(({ facts, ...record }) => {
    assert.equal(record.state, 'completed')
    assert.equal(record.reserved, 0)
    assert.equal(hash(fs.readFileSync(join(RUN29, p, record.name))), record.sha)
    return { ...record, count: facts.length, fingerprint: hash(JSON.stringify(facts)) }
  })
  fs.writeFileSync(
    join(RUN29, p + '-audit.json'),
    JSON.stringify({ snapshot, rows: clean }, null, 2) + '\n',
  )
}
if (fs.existsSync(join(RUN29, '../recheck/SM.jsonl'))) {
  const docs = fs
    .readFileSync(join(RUN29, '../recheck/SM.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
  const probes = JSON.parse(fs.readFileSync('docs/benchmarks/w28-20261226/context-SM.json'))
  const original = fs
    .readFileSync('docs/benchmarks/w28-20261226/audit-SM.jsonl', 'utf8')
    .trim()
    .split('\n')
    .map((x) => JSON.parse(x))
  const audit = docs.map(({ claims, ...r }) => {
    const trigger = probes.find((p) => p.name + '.md' === r.path).trigger
    assert.equal(r.sha, original.find((p) => p.path === r.path).sha)
    assert.equal(r.state, 'completed')
    assert(claims.every((c) => c.verified))
    return {
      ...r,
      trigger,
      hit: claims.some((c) => c.quote.toLowerCase().includes(trigger.toLowerCase())),
      count: claims.length,
      markers: claims.filter((c) => /^:::/.test(c.quote)).length,
    }
  })
  assert.equal(audit.length, 16)
  fs.writeFileSync(join(RUN29, 'regression.json'), JSON.stringify(audit, null, 2) + '\n')
}
