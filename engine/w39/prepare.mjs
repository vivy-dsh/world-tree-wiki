import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
import { openLibrary } from '../../dist/src/library.js'
import { tasks } from './tasks.mjs'
import { createHash } from 'node:crypto'
const dir = process.argv[2],
  bundles = []
for (const [repo, rev, task] of tasks) {
  const git = (...args) =>
    execFileSync('git', ['-C', join(dir, repo), ...args], { encoding: 'utf8' }).trimEnd()
  const parent = git('rev-parse', rev + '^')
  const load = (file) => git('show', parent + ':' + file)
  const test = load('test.js'),
    code = load('index.js'),
    readme = load('readme.md')
  const symbols = [...new Set(code.match(/\b[a-z][a-zA-Z]{3,}\b/g))].filter(
    (x) =>
      /[A-Z]/.test(x) ||
      ['count', 'indent', 'separator', 'signed', 'space', 'binary', 'locale'].includes(x),
  )
  const words = task
    .toLowerCase()
    .split(/\W+/)
    .filter((x) => x.length > 3)
  const rank = (text) => words.filter((w) => text.toLowerCase().includes(w)).length
  const sorted = (xs) => xs.sort((a, b) => rank(b) - rank(a))
  const assertions = test
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s.length > 8)
  const fallback = '\n' + readme + '\n' + test
  const A = sorted(readme.split(/\n\n+/)).join('\n') + fallback
  const B = sorted(assertions.filter((s) => symbols.some((w) => s.includes(w)))).join('\n') + fallback
  const history = git(
    'log',
    '--first-parent',
    '--reverse',
    '--format=%H%x09%as%x09%s',
    parent,
    '--',
    'test.js',
    'readme.md',
    'index.js',
  )
    .split('\n')
    .map((x) => x.split('\t'))
  const facts = history
    .map(([hash, date, title]) => {
      const diff = git('show', '--format=', '--unified=0', hash, '--', 'test.js', 'readme.md')
      const active = diff
        .split('\n')
        .filter((x) => x.startsWith('+') && !x.startsWith('+++'))
        .map((x) => x.slice(1).trim())
        .filter((x) => x.length > 10 && (test.includes(x) || readme.includes(x)))
      return { hash, date, title, active }
    })
    .filter((x) => x.active.length && !/^(meta|tweak|update dependencies)/i.test(x.title))
  const now = test
    .split(/(?=^test\()/m)
    .filter((x) => x.trim())
    .map((s, i) => ({
      hash: 'test' + i,
      date: 'current',
      title: s.split('\n')[0],
      active: s
        .split('\n')
        .slice(1)
        .filter((s) => s.length > 8),
    }))
    .filter((x) => x.active.length)
  function wiki(list, long) {
    const db = openLibrary(':memory:', false)
    let last = ''
    const docs = new Map()
    for (const [i, x] of list.entries()) {
      const key = 'item' + i
      const text = x.date + ' ' + x.title + '\n' + x.active.slice(0, 6).join('\n').slice(0, 420)
      db.save({
        id: key,
        version: 0,
        body: '# ' + key + '\n' + text + (last ? '\n[[' + last + ']]' : ''),
      })
      docs.set(key, text)
      last = key
    }
    const hits = db.explore({ task, budget: 8192, semantic: true, entry: last }).items
    const direct = db
      .search(task)
      .filter((x) => x.reason === 'direct')
      .map((x) => x.id)
    const pick = (order) =>
      [...new Set([...order, ...[...docs.keys()].reverse()])]
        .map((id) => docs.get(id)?.slice(0, 225))
        .join('\n') + fallback
    const selected = pick(direct)
    const proactive = pick(hits.map((x) => x.id))
    db.close()
    return { selected, proactive }
  }
  const current = wiki(now, false),
    past = wiki(facts, true)
  const contexts = { A, B, C: current.selected, D: past.selected, E: past.proactive }
  console.log(repo, rev, history.length, facts.length, history[0][1], history.at(-1)[1])
  bundles.push({
    repo,
    rev,
    parent,
    task,
    code,
    contexts,
    history: history.length,
    first: history[0][1],
    last: history.at(-1)[1],
    retained: facts.length,
    digest: createHash('sha256').update(JSON.stringify(contexts)).digest('hex'),
  })
}
writeFileSync(join(dir, 'inputs.json'), JSON.stringify(bundles))
