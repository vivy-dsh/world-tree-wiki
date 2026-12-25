// Synthetic held-out tasks. Keep fixture construction independent of the prompt.
import { openLibrary } from '../dist/src/library.js'
import { localModel, generate } from '../dist/src/generate.js'
import { writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
const model = localModel(process.env)
if (!model || !process.env.PILOT_OUTPUT) throw Error('Explicit local model and output required')
const rows = []
const projects = ['松柏', '山茶', '白桦', '海棠', '秋实']
const subjects = ['紧急入园', '通道放行', '晚班巡查', '车辆外借', '门禁移交', '临时开柜']
const events = ['create', 'replace', 'repeat', 'withdraw', 'multiple', 'locked']
let seed = 7129
function random(n) {
  seed = (seed * 16807) % 2147483647
  return seed % n
}
const tasks = Array.from({ length: 30 }, (_, i) => {
  const subject = projects[Math.floor(i / 6)] + subjects[i % 6]
  const code = 'P' + (1000 + random(8900)),
    prior = 'P' + (1000 + random(8900))
  const sentence = (code) => subject + '：现场需出示通行凭证 ' + code + '。'
  const type = events[i % 6]
  const first = sentence(type === 'replace' ? prior : code)
  return { subject, first, next: sentence(code), type, expected: type === 'withdraw' ? '未知' : code }
})
async function query(context, subject) {
  const messages = [
    { role: 'system', content: '仅据当前资料回答问题，只返回编号，例如 P1234。证据不足只输出未知。' },
    { role: 'user', content: JSON.stringify({ question: subject + '需要哪一张凭证？', context }) },
  ]
  const r = await fetch(model.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: model.name, temperature: 0, max_tokens: 32, messages }),
    signal: AbortSignal.timeout(45000),
  })
  if (!r.ok) throw Error('model ' + r.status)
  const out = await r.json()
  return { answer: out.choices[0].message.content.trim(), tokens: out.usage.total_tokens }
}
for (let repeat = 0; repeat < 3; repeat++) {
  for (const [i, t] of tasks.entries()) {
    const db = openLibrary(':memory:', false)
    const jobs = []
    async function ingest(id, mode = 'publish') {
      const job = db.jobs.start(
        {
          idempotencyKey: 'batch' + jobs.length,
          mode,
          reason: '资料变化',
          sources: [{ pageId: id, revision: db.read(id).version }],
        },
        model,
      )
      let r
      do {
        await wait(30)
        r = db.jobs.read(job.id)
      } while (!['blocked', 'failed', 'no_change', 'completed'].includes(r.state))
      jobs.push({ state: r.state, input: r.input, output: r.output, reused: r.reused, error: r.error })
    }
    const current = [t.first]
    if (t.type === 'locked')
      db.apply({
        idempotencyKey: 'lock',
        reason: 'manual',
        changes: [
          {
            op: 'create',
            slug: t.subject,
            body: '# ' + t.subject + '\n待复核',
            expected: 0,
            locked: true,
          },
        ],
      })
    db.save({ id: 'memo', body: t.first, version: 0 })
    await ingest('memo')
    if (t.type === 'replace') {
      db.save({ id: 'memo', body: t.next, version: 1 })
      current[0] = t.next
      await ingest('memo')
    }
    if (t.type === 'repeat') await ingest('memo')
    if (t.type === 'withdraw') {
      await ingest('memo', 'retract')
      current.length = 0
    }
    if (t.type === 'multiple') {
      db.save({ id: 'memo2', body: t.next, version: 0 })
      current.push(t.next)
      await ingest('memo2')
    }
    const baseline = await Promise.all(
      current.map((text, id) =>
        generate({ id: 'memo' + id, chunks: [{ text }] }, 'extract', null).then((r) => r.body),
      ),
    )
    const results = db.search(t.subject)
    const select = (expand) =>
      results.filter((p) => expand || p.reason !== 'neighbor').map((p) => db.read(p.id).body)
    const contexts = { A: current, B: baseline, C: select(false), D: select(true) }
    const outcomes = {}
    const order = ['A', 'B', 'C', 'D']
    for (let k = 3; k > 0; k--) {
      const p = random(k + 1)
      ;[order[p], order[k]] = [order[k], order[p]]
    }
    for (const group of order) {
      const context = contexts[group].join('\n').slice(0, 1800)
      const { answer, tokens } = await query(context, t.subject)
      outcomes[group] = { ok: answer === t.expected, tokens, answer, chars: context.length }
    }
    rows.push({
      repeat,
      i,
      event: t.type,
      expected: t.expected,
      jobs,
      outcomes,
      neighbors: results.filter((p) => p.reason === 'neighbor').length,
    })
    writeFileSync(process.env.PILOT_OUTPUT, JSON.stringify(rows, null, 2) + '\n')
    db.close()
  }
  console.log('finished round', repeat + 1)
}
