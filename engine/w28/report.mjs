import { cases, tasks, check } from './cases.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
const { RUN, EL } = process.env
const { Linter } = createRequire(import.meta.url)(EL)
const sum = (rows, key) => rows.reduce((a, r) => a + r[key], 0)
const hash = (s) => createHash('sha256').update(s).digest('hex')
const load = (name) =>
  fs
    .readFileSync(join(RUN, name), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
const ref = Object.fromEntries(cases.map(([rule, , options]) => [rule, options]))
for (const task of tasks) {
  const good = Object.fromEntries(task.map((i) => [cases[i][0], ref[cases[i][0]]]))
  assert(check(Linter, task, good))
  assert(!check(Linter, task, {}))
}
const result = { build: {}, runs: {} }
const docs = new Map(cases.map(([key]) => [key, fs.readFileSync(join(RUN, 'docs', key + '.md'), 'utf8')]))
for (const tag of ['SM', 'LG']) {
  const jobs = load(tag + '.jsonl')
  assert.equal(new Set(jobs.map((j) => j.path)).size, 16)
  const rows = jobs.map((j) => {
    const { claims, ...rest } = j
    const key = j.path.slice(0, -3),
      raw = docs.get(key)
    assert.equal(hash(raw), j.sha)
    const probe = cases.find((c) => c[0] === key)[5]
    const evidence = claims.map((c) => ({
      title: c.title,
      hash: hash(c.quote),
      offset: raw.indexOf(c.quote),
      length: c.quote.length,
      verified: c.verified,
      probe: probe.test(c.quote),
      marker: /^:::/.test(c.quote),
      caption: /^Examples of /.test(c.quote),
    }))
    return { ...rest, evidence }
  })
  const all = rows.flatMap((r) => r.evidence)
  const index = new Map()
  for (const row of rows)
    for (const c of row.evidence) {
      if (!index.has(c.title)) index.set(c.title, new Set())
      index.get(c.title).add(row.path)
    }
  const crossTitles = [...index].filter(([, set]) => set.size > 1).map(([title]) => title)
  result.build[tag] = {
    crossTitles,
    input: sum(rows, 'input'),
    output: sum(rows, 'output'),
    calls: sum(rows, 'calls'),
    completed: rows.filter((r) => r.state === 'completed').length,
    claims: all.length,
    verified: all.filter((c) => c.verified).length,
    exact: all.filter((c) => c.offset >= 0).length,
    markers: all.filter((c) => c.marker).length,
    captions: all.filter((c) => c.caption).length,
    probes: rows.filter((r) => r.evidence.some((c) => c.probe)).map((r) => r.path),
    projection: load('project-' + tag + '.log')[0],
  }
  fs.writeFileSync(
    join(RUN, 'audit-' + tag + '.jsonl'),
    rows.map((x) => JSON.stringify(x)).join('\n') + '\n',
  )
}
function failure(task, patch) {
  for (const i of task) {
    const key = cases[i][0]
    if (!Array.isArray(patch?.[key])) return 'schema'
    try {
      new Linter().verify('let x;', { rules: { [key]: ['error', ...patch[key]] } })
    } catch {
      return 'schema'
    }
  }
  return 'behaviorOrContract'
}
for (const prefix of ['run', 'typed'])
  for (const arm of ['raw', 'SM', 'LG']) {
    const records = load(prefix + '-' + arm + '.jsonl')
    assert.equal(records.length, tasks.length)
    const passed = [],
      schema = [],
      other = []
    for (const [id, r] of records.entries()) {
      assert.equal(!!r.typed, prefix === 'typed')
      assert.equal(r.arm, arm)
      assert.equal(r.id, id)
      const task = tasks[id]
      assert.deepEqual(
        r.evidence.map((x) => x.name),
        task.map((i) => cases[i][0]),
      )
      for (const e of r.evidence) assert.equal(e.sha, hash(docs.get(e.name)))
      for (const a of r.attempts) assert.equal(check(Linter, task, a.patch), a.pass)
      const last = r.attempts.at(-1)
      if (last.pass) passed.push(id)
      else if (failure(task, last.patch) === 'schema') schema.push(id)
      else other.push(id)
    }
    const calls = records.flatMap((r) => r.attempts)
    const first = records.map((r) => r.attempts[0])
    result.runs[prefix + '-' + arm] = {
      passed,
      schema,
      other,
      calls: calls.length,
      firstPass: first.filter((a) => a.pass).length,
      firstInput: sum(first, 'input'),
      input: sum(calls, 'input'),
      output: sum(calls, 'output'),
      truncated: calls.filter((r) => r.finish === 'length').length,
    }
  }
fs.writeFileSync(join(RUN, 'summary.json'), JSON.stringify(result, null, 2) + '\n')
console.log(JSON.stringify(result))
