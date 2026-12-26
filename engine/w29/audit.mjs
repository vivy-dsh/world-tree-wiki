import fs from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const { RUN29, E2 } = process.env
const records = (name) =>
  new Map(
    fs
      .readFileSync(join(RUN29, name + '.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => {
        const r = JSON.parse(l)
        return [r.key, r]
      }),
  )
const ablated = records('ablation'),
  calls = records('answers')
const { results } = JSON.parse(fs.readFileSync(join(RUN29, 'results.json')))
assert.equal(ablated.size, 48)
for (const arm of ['raw', 'edges', 'guide', 'wiki']) {
  let identical = 0,
    covered = 0,
    visible = 0
  for (const { id, project, unseen } of results) {
    const { paths } = JSON.parse(fs.readFileSync(join(E2, 'e2/data', project + '.tasks.json'))).find(
      (t) => t.id === id,
    )
    const key = id + '/' + arm
    const r = ablated.get(key)
    if (calls.has(key)) assert.equal(r.hash, calls.get(key).hash)
    if (r.hash === calls.get(id + '/wiki').hash) identical++
    if (
      paths.some((path) =>
        path.every((p) => r.spans.some(([f, s, e]) => f === p.file && p.start <= e && s <= p.end)),
      )
    )
      covered++
    visible += unseen.filter((f) => r.spans.some(([name]) => name === f)).length
  }
  console.log({ arm, identical, covered, visible })
}
