// This fixture executes only the pinned, reviewed pure predicate with validated literal arrays.
import { local } from './w28/local.mjs'
import { execFileSync } from 'node:child_process'
import { stripTypeScriptTypes } from 'node:module'
import { writeFileSync } from 'node:fs'
import { imports } from '../dist/src/source-map.js'
import { openLibrary } from '../dist/src/library.js'
const [, , root, config, out] = process.argv
const git = (...args) =>
  execFileSync('git', ['--no-replace-objects', '-C', root, ...args], { encoding: 'utf8' }).trim()
const rev = git('rev-parse', 'cfb8300e68bd5d81a7b9236facfdd537dba88ca4^')
const paths = ['src/top-level.ts', 'src/adapter.ts', 'src/tool.ts']
const source = paths.map((p) => git('show', rev + ':' + p))
const edges = paths.flatMap((p, i) => imports(p, source[i], new Set(paths)).links)
const graph = edges.map((l) => l.from + ':' + l.line + ' -> ' + l.to).join('\n')
const log = git('log', '-3', '--format=%s', '--name-only', rev, '--', paths[0])
const db = openLibrary(':memory:', false)
paths.forEach((p, i) =>
  db.save({
    id: ['policy', 'adapter', 'tool'][i],
    version: 0,
    body:
      '# ' +
      p +
      '\n' +
      source[i]
        .split('\n')
        .filter((l) => l.includes('carriesPersona('))
        .join('\n') +
      (i ? '\n[[policy]]' : ''),
  }),
)
const hints = db
  .explore({ task: 'carriesPersona', entry: 'policy', known: ['policy'] })
  .items.map((x) => x.reason + ' ' + x.excerpt)
  .join('\n')
db.close()
const names = ['dsh-superagent-router', 'dsh-superagent-worker', 'dsh-daily-deputy']
const tasks = [
  'Keep the daily deputy (dsh-daily-deputy) free of persona injection. Preserve other behavior.',
  'Keep existing behavior. Audit only the normal router (dsh-superagent-router).',
]
const results = []
await local(config, async (post) => {
  for (const task of tasks) {
    for (const arm of ['prior', 'A', 'B', 'C', 'D']) {
      const full = [
        arm === 'D' ? hints : '',
        arm >= 'C' ? log : '',
        arm >= 'B' ? graph : '',
        source[0],
        source[1],
        source[2],
      ]
        .filter(Boolean)
        .join('\n')
      const tokens = (
        await post('/tokenize', { content: full, add_special: false, parse_special: false })
      ).tokens
      const evidence =
        arm === 'prior' ? '' : (await post('/detokenize', { tokens: tokens.slice(0, 510) })).content
      const prompt =
        task +
        '\nBe concise. Use empty strings if unknown. Predict additional affected capabilities besides the persona text. List their source file names and provide an exact supporting code line. Return the complete proposed PERSONA_EXEMPT_PRESETS array (also when unchanged).\n' +
        evidence
      const r = await post('/v1/chat/completions', {
        model: 'local',
        temperature: 0,
        seed: 37,
        max_tokens: 200,
        messages: [{ role: 'user', content: prompt }],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'patch',
            strict: true,
            schema: {
              type: 'object',
              properties: {
                presets: { type: 'array', items: { type: 'string', enum: names }, maxItems: 3 },
                files: { type: 'string', maxLength: 36 },
                impact: { type: 'string', maxLength: 55 },
                quote: { type: 'string', maxLength: 90 },
              },
              required: ['files', 'impact', 'quote', 'presets'],
              additionalProperties: false,
            },
          },
        },
      })
      let answer
      try {
        answer = JSON.parse(r.choices[0].message.content)
      } catch {
        answer = { presets: [], files: '', quote: '', invalid: true }
      }
      results.push({ task, arm, answer, usage: r.usage })
      console.log(arm, r.usage.total_tokens)
      writeFileSync(out, JSON.stringify({ rev, results }, null, 2))
    }
  }
})
for (const row of results) {
  const { answer, task } = row
  if (!Array.isArray(answer.presets) || !answer.presets.every((s) => names.includes(s)))
    throw Error('invalid preset')
  const code = source[0].replace("['dsh-superagent-worker']", JSON.stringify(answer.presets))
  const { carriesPersona } = await import(
    'data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(code)).toString('base64')
  )
  const run = (agentPreset, origin) => carriesPersona({ session: { header: { agentPreset, origin } } })
  row.pass =
    run(names[0]) &&
    !run(names[1]) &&
    run(names[2]) === (task === tasks[1]) &&
    run(undefined) &&
    !run(undefined, 'subagent')
  row.cited =
    !!answer.quote.trim() &&
    [1, 2].some(
      (i) =>
        answer.files.includes(paths[i].slice(4)) &&
        source[i].includes(answer.quote.trim()) &&
        answer.quote.includes('carriesPersona'),
    )
  row.changed = JSON.stringify(answer.presets) !== JSON.stringify([names[1]])
}
writeFileSync(out, JSON.stringify({ rev, results }, null, 2) + '\n')
