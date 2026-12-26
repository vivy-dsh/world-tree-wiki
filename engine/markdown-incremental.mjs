import fs from 'node:fs'
import { resolve, join, dirname } from 'node:path'
import { openSpaces } from '../dist/src/space.js'
import { managed } from '../dist/src/managed.js'
import { setTimeout as delay } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
const [source, output, config] = process.argv.slice(2)
if (!source || !output || !config || fs.existsSync(output))
  throw Error('Pass 2000-file vault, unused scratch path, local model configuration')
const root = resolve(output),
  primary = join(root, 'reference'),
  auto = join(root, 'tracked')
fs.mkdirSync(root)
const paths =
  process.argv[5] === 'packages'
    ? ['acp', 'attachment', 'boot', 'bundle'].map((p) => 'packages/' + p + '/README.zh.md')
    : [
        'docs/core-guidelines/data-exchange.zh.md',
        'docs/upgrade-guide/v0.2.2-rc.5/compaction-summary-preview/guide.zh.md',
        'docs/upgrade-guide/v0.2.2-rc.2/deepseek-files-timeout/guide.zh.md',
        'docs/upgrade-guide/v0.2.1-alpha.4/session-model-selection/guide.zh.md',
      ]
for (const p of fs.readdirSync(source, { recursive: true }).filter((x) => x.endsWith('.md'))) {
  const dest = join(paths.includes(p.replaceAll('\\', '/')) ? auto : primary, p)
  fs.mkdirSync(dirname(dest), { recursive: true })
  fs.copyFileSync(join(source, p), dest, fs.constants.COPYFILE_EXCL)
}
const spaces = openSpaces(join(root, 'bench.sqlite')),
  db = spaces.get(),
  model = managed(resolve(config))
if (!model) throw Error('Local model required')
const log = (data) => {
  console.log(JSON.stringify(data))
  fs.appendFileSync(join(root, 'jobs.jsonl'), JSON.stringify(data) + '\n')
}
const now = () => performance.now()
const busy = ['queued', 'extracting', 'resolving', 'planning', 'validating', 'committing']
async function wait(n, phase, start) {
  const printed = new Set()
  while (now() - start < 720000) {
    const jobs = db.jobs.list()
    for (const j of jobs.slice(0, Math.max(0, jobs.length - n)).reverse()) {
      if (printed.has(j.id) || busy.includes(j.state)) continue
      printed.add(j.id)
      const detail = db.jobs.read(j.id)
      const evidence = detail.plan.flatMap((p) => p.items ?? [])
      const verified = evidence.filter(
        (f) => db.resolve(f.ref).text.includes(f.quote) && f.quote.includes(f.title),
      )
      log({
        extraction: detail.extraction ?? 'direct',
        claims: evidence.length,
        verified: verified.length,
        phase,
        state: j.state,
        elapsed: j.elapsed,
        wall: Math.round(now() - start),
        version: j.sources[0].revision,
        doc: ids.get(j.sources[0].pageId),
        calls: j.calls,
        input: j.input,
        output: j.output,
        cache: j.reused,
        estimated: j.estimated,
        error: j.error,
        pages: j.pages,
      })
    }
    if (
      printed.size >= (phase === 'baseline' ? paths.length : 1) &&
      !jobs.some((j) => busy.includes(j.state))
    )
      return
    await delay(250)
  }
  throw Error('Timed out')
}
// Observe validation failures without retaining the source or the response.
const request = model.request
model.request = async (options) => {
  const res = await request(options)
  if (res.ok) {
    const batch = JSON.parse(JSON.parse(options.body).messages[1].content)
    const data = await res.clone().json()
    log({ usage: data.usage, finish: data.choices[0]?.finish_reason })
    try {
      const items = JSON.parse(data.choices[0].message.content).items
      let missingHandle = 0,
        missingTitle = 0,
        missingQuote = 0,
        invalidName = 0
      if (JSON.parse(options.body).response_format.type === 'json_schema') {
        log({
          selected: items.length,
          invalidIds: items.filter((i) => !batch.some((c) => c.handle === i.handle)).length,
        })
        return res
      }
      for (const f of items) {
        const c = batch.find((c) => c.handle === f.handle)
        if (!c) missingHandle++
        else {
          if (!c.text.includes(f.title)) missingTitle++
          if (!c.text.includes(f.quote)) missingQuote++
          if (!/^[-\p{L}\p{N}_. ]{1,100}$/u.test(f.title)) invalidName++
        }
      }
      log({ items: items.length, missingHandle, missingTitle, missingQuote, invalidName })
    } catch {
      log({ invalidStructure: true })
    }
  }
  return res
}
let ids
try {
  db.files.manage({ action: 'bind', root: primary })
  const mounts = db.files.manage({ action: 'bind', root: auto })
  log({ model: model.name, counts: mounts.map((m) => m.count), budget: db.jobs.budget() })
  if (mounts[1].count !== paths.length) throw Error('Skipped fixture')
  const docs = db.search().filter((p) => p.mountId === mounts[1].id)
  ids = new Map(docs.map((d) => [d.id, paths.indexOf(d.path)]))
  db.files.configure(db.jobs, model)
  let start = now()
  db.files.manage({ action: 'policy', id: mounts[1].id, access: 'read', strategy: 'auto' })
  await wait(0, 'baseline', start)
  let count = db.jobs.list().length
  const file = join(auto, paths[2]),
    old = fs.readFileSync(file, 'utf8')
  start = now()
  for (let i = 0; i < 5; i++)
    fs.writeFileSync(file, old + '\n\n压测备注：联调记录版本为 ' + (i + 1) + '。\n')
  await wait(count, 'edit', start)
  await delay(1500)
  log({ changedJobs: db.jobs.list().length - count })
  count = db.jobs.list().length
  fs.writeFileSync(file, fs.readFileSync(file))
  await delay(1300)
  db.files.manage({ action: 'sync' })
  log({ unchangedJobs: db.jobs.list().length - count })
  start = now()
  const p = docs.find((d) => d.path === paths[2])
  db.jobs.start(
    {
      mode: 'preview',
      sources: [{ pageId: p.id, revision: db.files.read(p.id).version }],
      reason: 'repeat exact version',
      idempotencyKey: randomUUID(),
    },
    model,
  )
  await wait(count, 'repeat', start)
} finally {
  spaces.close()
  model.close()
}
