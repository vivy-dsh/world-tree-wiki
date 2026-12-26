import fs from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { managed } from '../../dist/src/managed.js'
import { openSpaces } from '../../dist/src/space.js'
import { setTimeout as sleep } from 'node:timers/promises'
const dir = process.env.RUN,
  tag = process.argv[2]
const out = join(dir, tag + '.jsonl')
const model = managed(process.env[tag])
if (!model || fs.existsSync(out)) throw Error('Use fresh output and managed model')
const spaces = openSpaces(join(dir, tag + '.sqlite')),
  db = spaces.get()
try {
  db.files.manage({ action: 'bind', root: join(dir, 'docs') })
  const docs = db
    .search()
    .filter((p) => p.path)
    .sort((a, b) => a.path.localeCompare(b.path, 'en'))
  if (docs.length !== 16) throw Error('Missing inputs')
  for (const doc of docs) {
    const sha = createHash('sha256')
      .update(fs.readFileSync(join(dir, 'docs', doc.path)))
      .digest('hex')
    let j = db.jobs.start(
      {
        sources: [{ pageId: doc.id, revision: doc.version }],
        mode: 'publish',
        reason: 'W2.8',
        idempotencyKey: doc.path,
      },
      model,
    )
    while (
      ['queued', 'extracting', 'resolving', 'planning', 'validating', 'committing'].includes(j.state)
    ) {
      await sleep(150)
      j = db.jobs.read(j.id)
    }
    const claims = []
    for (const p of db.search().filter((p) => !p.path)) {
      for (const c of p.meta.claims ?? [])
        if (c.ref.pageId === doc.id)
          claims.push({
            title: p.title,
            quote: c.quote,
            verified: db.resolve(c.ref).text.includes(c.quote),
          })
    }
    const { state, input, output, calls, error, estimated, elapsed, reserved } = j
    const row = {
      path: doc.path,
      sha,
      state,
      input,
      output,
      calls,
      error,
      estimated,
      elapsed,
      reserved,
      claims,
    }
    fs.appendFileSync(out, JSON.stringify(row) + '\n')
    console.log(doc.path, state, input, output, claims.length, error)
  }
} finally {
  spaces.close()
  model.close()
}
