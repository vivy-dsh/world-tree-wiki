import fs from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const { RUN29, E2 } = process.env
const { testPatch } = await import(pathToFileURL(join(E2, 'e2/judge.mjs')))
const { snapshot } = await import(pathToFileURL(join(E2, 'e2/snapshot.mjs')))
const read = (name) => JSON.parse(fs.readFileSync(join(RUN29, name + '.json')))
const raw = fs.readFileSync(join(RUN29, 'answers.jsonl'), 'utf8')
const records = new Map(
  raw
    .trim()
    .split('\n')
    .map((l) => {
      const r = JSON.parse(l)
      return [r.key, r]
    }),
)
assert.equal(records.size, 36)
const nav = new Map(
  fs
    .readFileSync(join(RUN29, 'navigation.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => {
      const r = JSON.parse(l)
      return [r.key, r]
    }),
)
assert.equal(nav.size, 24)
const results = []
const has = (arr, s) => Array.isArray(arr) && arr.includes(s)
for (const { id, project, entry, prompt } of read('public')) {
  const task = JSON.parse(fs.readFileSync(join(E2, 'e2/data', project + '.tasks.json'))).find(
    (t) => t.id === id,
  )
  const files = snapshot(join(E2, '.runs/e2', project))
  assert.equal(task.prompt, prompt)
  assert.equal(
    createHash('sha256').update(JSON.stringify(files)).digest('hex'),
    read(project + '-audit').snapshot,
  )
  assert.equal((await testPatch(files, task, [])).ok, false)
  assert.equal((await testPatch(files, task, task.gold)).ok, true)
  const prior = records.get(id + '/prior').answer?.files
  const required = [...new Set(task.paths[0].map((r) => r.file))].filter((f) => f !== entry)
  assert(
    required.length > 0 &&
      task.paths.every((path) => required.every((f) => path.some((r) => r.file === f))),
  )
  const unseen = required.filter((f) => !has(prior, f))
  const pair = { id, project, entry, required, unseen }
  for (const arm of ['raw', 'wiki']) {
    const r = records.get(id + '/' + arm)
    const probe = nav.get(r.key)
    assert.deepEqual(probe.spans, r.spans)
    const choices = probe.answer?.files ?? []
    assert(Array.isArray(choices) && choices.length <= 2)
    const patch = Array.isArray(r.answer?.patch) ? r.answer.patch : []
    const found = Array.isArray(r.answer?.findings) ? r.answer.findings : []
    const grade = await testPatch(files, task, patch)
    const visible = (f) => r.spans.some(([file]) => file === f)
    const acted = (f) => visible(f) && patch.some((p) => p?.file === f)
    const identified = (f) =>
      visible(f) && found.some((x) => x?.file === f && typeof x.reason === 'string' && x.reason.trim())
    const covered = task.paths.some((path) =>
      path.every((region) =>
        r.spans.some(
          ([file, start, end]) => file === region.file && region.start <= end && start <= region.end,
        ),
      ),
    )
    pair[arm] = {
      status: r.finish === 'length' ? 'truncated' : grade.status,
      checks: grade.checks,
      route: unseen.filter((f) => visible(f) && choices.includes(f)),
      navInput: probe.input,
      navOutput: probe.output,
      ok: grade.ok && r.finish !== 'length',
      covered,
      allVisible: required.every(visible),
      seen: unseen.filter(visible),
      named: unseen.filter(identified),
      edited: unseen.filter(acted),
      discovered: unseen.filter((f) => identified(f) && acted(f)),
      input: r.input,
      output: r.output,
      padding: r.padding,
    }
  }
  assert.equal(pair.raw.input, pair.wiki.input)
  assert.equal(pair.raw.navInput, pair.wiki.navInput)
  results.push(pair)
}
const costs = {}
for (const suffix of ['prior', 'raw', 'wiki']) {
  const rr = [...records.values()].filter((r) => r.key.endsWith('/' + suffix))
  costs[suffix] = {
    input: rr.reduce((a, r) => a + r.input, 0),
    output: rr.reduce((a, r) => a + r.output, 0),
  }
}
for (const arm of ['raw', 'wiki'])
  costs[arm + 'Navigation'] = {
    input: results.reduce((n, r) => n + r[arm].navInput, 0),
    output: results.reduce((n, r) => n + r[arm].navOutput, 0),
  }
const summary = { costs, results }
if (process.argv.includes('--verify')) assert.deepEqual(summary, read('results'))
else fs.writeFileSync(join(RUN29, 'results.json'), JSON.stringify(summary, null, 2) + '\n')
console.log(costs)
for (const r of results)
  console.log(
    r.id,
    r.unseen.length,
    r.raw.status,
    r.wiki.status,
    r.raw.discovered.length,
    r.wiki.discovered.length,
  )
