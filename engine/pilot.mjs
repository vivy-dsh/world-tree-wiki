// Frozen synthetic pilot. Never send user files to the model.
import { openLibrary } from '../dist/src/library.js'
import { setTimeout as wait } from 'node:timers/promises'
import { localModel } from '../dist/src/generate.js'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const model = localModel(process.env)
assert.ok(model, 'Supply an explicit loopback model for this development-only pilot')
const subjects = [
  '退款审批',
  '库存盘点',
  '合同复核',
  '批次入库',
  '出库检查',
  '凭证归档',
  '付款确认',
  '审计抽样',
  '票据核销',
  '采购核准',
]
const rules = ['必须保留原始编号', '每次需要双人复核', '只允许工作日办理']
const output = []
for (let i = 0; i < Number(process.argv[2] || 30); i++) {
  const title = subjects[i % subjects.length],
    predicate = rules[Math.floor(i / subjects.length)]
  const db = openLibrary(':memory:', false)
  db.save({ id: 'source', version: 0, body: title + '：' + predicate + '。' })
  const start = Date.now()
  const j = db.jobs.start(
    {
      mode: 'publish',
      idempotencyKey: 'pilot',
      reason: 'test',
      sources: [{ pageId: 'source', revision: 1 }],
    },
    model,
  )
  let r
  do {
    await wait(80)
    r = db.jobs.read(j.id)
  } while (!['blocked', 'failed', 'completed', 'no_change'].includes(r.state))
  const row = {
    i,
    model: model.name,
    state: r.state,
    correct:
      r.state === 'completed' &&
      db.search(title).some((p) => p.id === title && p.excerpt.includes(predicate)),
    error: r.error,
    calls: r.calls,
    input: r.input,
    output: r.output,
    ms: Date.now() - start,
  }
  console.log(JSON.stringify(row))
  output.push(row)
  db.close()
  if (process.env.PILOT_OUTPUT)
    writeFileSync(process.env.PILOT_OUTPUT, JSON.stringify(output, null, 2) + '\n')
}
