import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { imports } from '../dist/src/source-map.js'
import { openLibrary } from '../dist/src/library.js'
import { local } from './w28/local.mjs'
const [, , root, config, out] = process.argv
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
const tasks = [
  ['8490343', 'Review AutoDream persona proposals in the panel'],
  ['e5beb54', 'Replay candidate changes over a newer head'],
  ['bc597db', 'Merge persona proposals line by line in the panel'],
  ['acbf0a3', 'Add avatar engagement API and panel support'],
]
const results = []
await local(config, async (post) => {
  const matched = process.argv.includes('--match')
  const m = {
    name: 'local',
    request: async ({ body }) => ({ json: () => post('/v1/chat/completions', JSON.parse(body)) }),
  }
  for (const [commit, task] of tasks) {
    const rev = git('rev-parse', commit + '^')
    const paths = git('ls-tree', '-r', '--name-only', rev, 'src')
      .split('\n')
      .filter((p) => /\.[jt]s$/.test(p))
    const files = new Set(paths)
    const db = openLibrary(':memory:', false)
    const words = task
      .toLowerCase()
      .split(' ')
      .filter((x) => x.length > 3)
    const links = [],
      raw = []
    const id = (p) => p.slice(4).split('.')[0]
    for (const p of paths) {
      const code = git('show', rev + ':' + p)
      const edges = imports(p, code, files).links.map((l) => id(l.to))
      if (edges.length) links.push(id(p) + ' -> ' + edges.join(','))
      const lines = code
        .split('\n')
        .filter((x) => !x.trim().startsWith('import'))
        .map((x) => ({ x: x.trim(), n: words.filter((w) => x.toLowerCase().includes(w)).length }))
        .filter((x) => x.n)
        .sort((a, b) => b.n - a.n)
      if (lines.length) raw.push({ p, text: lines[0].x.slice(0, 95), score: lines[0].n })
      db.save({
        id: id(p),
        version: 0,
        body:
          '# ' +
          id(p) +
          '\n' +
          lines
            .slice(0, 4)
            .map((o) => o.x.slice(0, 95))
            .join('\n') +
          '\n' +
          edges.map((x) => '[[' + x + ']]').join(' '),
      })
    }
    raw.sort((a, b) => b.score - a.score)
    const history = git('log', '-8', '--format=%s', '--name-only', rev, '--', 'src')
      .replaceAll('src/', '')
      .slice(0, 460)
    const hints = db
      .explore({ task, entry: raw.length ? id(raw[0].p) : undefined, budget: 1600 })
      .items.map((x) => [x.id, x.reason, ...x.via].join(' '))
      .join('\n')
    db.close()
    for (const arm of ['A', 'B', 'C', 'D']) {
      let context = [
        arm === 'D' ? 'Possible connections (verify):\n' + hints : '',
        arm >= 'C' ? history : '',
        arm >= 'B' ? links.join('\n') : '',
        raw.map((r) => id(r.p) + ' ' + r.text).join('\n'),
      ]
        .join('\n')
        .slice(0, 1500)
      if (matched) {
        const tokens = (
          await post('/tokenize', { content: context, add_special: false, parse_special: false })
        ).tokens
        if (tokens.length < 175) throw Error('not enough raw evidence')
        context = (await post('/detokenize', { tokens: tokens.slice(0, arm === 'D' ? 174 : 175) }))
          .content
      }
      const start = Date.now()
      const response = await m.request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(150000),
        body: JSON.stringify({
          model: m.name,
          temperature: 0,
          max_tokens: 86,
          messages: [
            {
              role: 'user',
              content:
                'Task: ' +
                task +
                '. Predict up to three distinct existing modules needing edits. Return names only from ' +
                paths.map(id).join(', ') +
                '. Context:\n' +
                context,
            },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'navigation',
              strict: true,
              schema: {
                type: 'object',
                properties: {
                  modules: {
                    type: 'array',
                    items: { type: 'string', enum: paths.map(id) },
                    minItems: 1,
                    maxItems: 3,
                  },
                },
                required: ['modules'],
                additionalProperties: false,
              },
            },
          },
        }),
      })
      const reply = await response.json()
      const selected = [...new Set(JSON.parse(reply.choices[0].message.content).modules)].slice(0, 3)
      results.push({ rev, task, arm, selected, ms: Date.now() - start, usage: reply.usage })
      console.log(commit, arm, selected, reply.usage.total_tokens)
    }
    const targets = git('diff', '--name-only', rev, commit, '--', 'src')
      .split('\n')
      .filter((x) => files.has(x))
      .map(id)
    for (const r of results.slice(-4)) {
      r.targets = targets
      r.hits = targets.filter((x) => r.selected.includes(x)).length
    }
    writeFileSync(out, JSON.stringify({ model: m.name, results }, null, 2) + '\n')
  }
})
