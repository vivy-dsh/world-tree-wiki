// Offline replay of recorded configuration patches. Does not run model-generated JavaScript.
import fs from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { cases, tasks, check } from './cases.mjs'
const req = createRequire(import.meta.url)
const dir = resolve(process.argv[2] ?? 'docs/benchmarks/w28-20261226')
const { Linter } = req(process.env.EL)
assert.equal(req(join(process.env.EL, 'package.json')).version, '10.5.0')
const load = (f) => fs.readFileSync(join(dir, f), 'utf8')
const lines = (f) =>
  load(f)
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
const summary = JSON.parse(load('summary.json'))
const hashes = new Map()
for (const tag of ['SM', 'LG']) {
  const docs = lines('audit-' + tag + '.jsonl')
  assert.equal(docs.length, 16)
  let facts = 0
  for (const d of docs) {
    if (tag === 'SM') hashes.set(d.path, d.sha)
    assert.equal(hashes.get(d.path), d.sha)
    facts += d.evidence.length
    assert(d.evidence.every((c) => c.verified))
  }
  assert.equal(facts, summary.build[tag].claims)
  assert.equal(
    docs.reduce((n, d) => n + d.input, 0),
    summary.build[tag].input,
  )
  assert.equal(
    docs.reduce((n, d) => n + d.output, 0),
    summary.build[tag].output,
  )
}
assert.equal(hashes.size, 16)
let attempts = 0
for (const arm of ['raw', 'SM', 'LG']) {
  const normal = lines('run-' + arm + '.jsonl')
  const typed = lines('typed-' + arm + '.jsonl')
  for (const rows of [normal, typed]) {
    assert.equal(rows.length, tasks.length)
    const key = (rows === normal ? 'run-' : 'typed-') + arm
    const wins = []
    for (const [i, r] of rows.entries()) {
      assert.equal(r.id, i)
      assert.equal(r.arm, arm)
      assert.equal(!!r.typed, rows === typed)
      assert.deepEqual(r.evidence, normal[i].evidence)
      assert.deepEqual(
        r.evidence.map((e) => e.name),
        tasks[i].map((j) => cases[j][0]),
      )
      for (const e of r.evidence) {
        assert.equal(e.sha, hashes.get(e.name + '.md'))
        assert(e.wikiTokens >= 0 && e.wikiTokens <= (arm === 'raw' ? 0 : 128))
      }
      assert(r.attempts.length === 1 || (r.attempts.length === 2 && r.attempts[0].issues > 0))
      for (const a of r.attempts) {
        assert.equal(check(Linter, tasks[i], a.patch), a.pass)
        attempts++
      }
      if (r.attempts.at(-1).pass) wins.push(i)
    }
    assert.deepEqual(wins, summary.runs[key].passed)
    for (const side of ['input', 'output'])
      assert.equal(
        rows.flatMap((r) => r.attempts).reduce((s, a) => s + a[side], 0),
        summary.runs[key][side],
      )
  }
}
console.log('Validated 120 tasks, ' + attempts + ' attempts and two builds')
