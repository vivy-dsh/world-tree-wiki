// Build without reading any task fixtures, existing E2 Wiki or test/patch metadata.
import fs from 'node:fs'
import { join, posix } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { openSpaces } from '../../dist/src/space.js'
import { managed } from '../../dist/src/managed.js'
const { E2, RUN29, SM } = process.env
const { snapshot } = await import(pathToFileURL(join(E2, 'e2/snapshot.mjs')))
const model = managed(SM)
const hash = (s) => createHash('sha256').update(s).digest('hex')
try {
  for (const project of ['semver', 'diff', 'validator']) {
    const files = snapshot(join(E2, '.runs/e2', project))
    const folder = join(RUN29, project)
    fs.mkdirSync(folder)
    const lines = []
    for (const [file, src] of Object.entries(files)) {
      if (!file.endsWith('.js')) continue

      for (const m of src.matchAll(/\brequire\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
        const partial = posix.join(posix.dirname(file), m[1])
        const dep = [partial, partial + '.js', partial + '/index.js'].find((x) => Object.hasOwn(files, x))
        if (dep)
          lines.push(
            '`' +
              file +
              '` requires `' +
              dep +
              '` at line ' +
              src.slice(0, m.index).split('\n').length +
              '.',
          )
      }
    }
    for (let i = 0; i < lines.length; i += 24)
      fs.writeFileSync(
        join(folder, 'modules-' + i + '.md'),
        '# ' + project + '\n' + lines.slice(i, i + 24).join('\n'),
      )
    // Split long README chapters at blank lines outside fenced code.
    let part = '',
      index = 0,
      fence = false
    const flush = () => {
      if (part.trim()) fs.writeFileSync(join(folder, 'guide-' + index++ + '.md'), part)
      part = ''
    }
    for (const line of files['README.md'].split('\n')) {
      if (/^(?:```|~~~)/.test(line)) fence = !fence
      part += line + '\n'
      if (!fence && part.length > 6200 && !line.trim()) flush()
    }
    flush()
    const spaces = openSpaces(join(RUN29, project + '.sqlite')),
      db = spaces.get()
    try {
      db.files.manage({ action: 'bind', root: folder })
      const rows = []
      for (const doc of db
        .search()
        .filter((x) => x.path)
        .sort((a, b) => a.path.localeCompare(b.path, 'en'))) {
        let j = db.jobs.start(
          {
            sources: [{ pageId: doc.id, revision: doc.version }],
            mode: 'publish',
            reason: 'Project onboarding',
            idempotencyKey: doc.path,
          },
          model,
        )
        while (
          ['queued', 'extracting', 'resolving', 'planning', 'validating', 'committing'].includes(j.state)
        ) {
          await sleep(50)
          j = db.jobs.read(j.id)
        }
        const { state, input, output, calls, reserved, error } = j
        const claims = db
          .search()
          .filter((x) => !x.path)
          .flatMap((x) => x.meta.claims ?? [])
          .filter((c) => c.ref.pageId === doc.id)
        const facts = claims.map(({ facet, section, quote, ref }) => {
          if (!db.resolve(ref).text.includes(quote)) throw Error('Unverified claim')
          return { facet, section, quote }
        })
        rows.push({
          name: doc.path,
          state,
          input,
          output,
          calls,
          reserved,
          error,
          sha: hash(fs.readFileSync(join(folder, doc.path))),
          facts,
        })
        console.log(project, doc.path, state, input, output, facts.length, error)
      }
      fs.writeFileSync(
        join(RUN29, project + '.json'),
        JSON.stringify({ snapshot: hash(JSON.stringify(files)), rows }),
      )
    } finally {
      spaces.close()
    }
  }
} finally {
  model.close()
}
