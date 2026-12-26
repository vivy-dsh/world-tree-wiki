import fs from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
const { RUN29, E2 } = process.env
const { snapshot } = await import(pathToFileURL(join(E2, 'e2/snapshot.mjs')))
const seeds = {
  'semver-rebuild': 'functions/inc.js',
  'semver-unicode-bounds': 'classes/comparator.js',
  'semver-build-ties': 'ranges/max-satisfying.js',
  'semver-full-version': 'functions/valid.js',
  'diff-01': 'lib/patch/parse.js',
  'diff-02': 'lib/patch/parse.js',
  'diff-03': 'lib/convert/xml.js',
  'diff-04': 'lib/diff/word.js',
  'validator-01': 'lib/isEmail.js',
  'validator-02': 'lib/isBoolean.js',
  'validator-03': 'lib/isPort.js',
  'validator-04': 'lib/toFloat.js',
}
const tasks = []
for (const project of ['semver', 'diff', 'validator']) {
  const files = snapshot(join(E2, '.runs/e2', project))
  for (const { id, prompt, kind } of JSON.parse(
    fs.readFileSync(join(E2, 'e2/data', project + '.tasks.json')),
  )) {
    if (kind !== 'cross') continue
    const entry = seeds[id]
    if (!files[entry]) throw Error(id)
    tasks.push({ project, id, entry, prompt })
  }
  fs.writeFileSync(join(RUN29, project + '-source.json'), JSON.stringify(files))
}
const body = JSON.stringify(tasks)
fs.writeFileSync(join(RUN29, 'public.json'), body)
console.log(tasks.length, createHash('sha256').update(body).digest('hex'))
