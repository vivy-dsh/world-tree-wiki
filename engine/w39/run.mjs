import { local } from '../w28/local.mjs'
import { readFileSync, existsSync, appendFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
const [, , dir, config] = process.argv
const file = join(dir, 'answers.jsonl'),
  cases = JSON.parse(readFileSync(join(dir, 'inputs.json')))
const seen = new Set(
  existsSync(file)
    ? readFileSync(file, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((s) => {
          const r = JSON.parse(s)
          return r.rev + r.arm
        })
    : [],
)
const risk = { type: 'string', maxLength: 130 }
const integer = { type: 'integer', minimum: 1 }
const patch = {
  type: 'object',
  properties: { start: integer, end: integer, body: { type: 'string' } },
  required: ['start', 'end', 'body'],
  additionalProperties: false,
}
await local(
  config,
  async (post) => {
    const enc = async (content) =>
      (await post('/tokenize', { content, add_special: false, parse_special: false })).tokens
    const dec = async (tokens) => (await post('/detokenize', { tokens })).content
    for (const [i, c] of cases.entries()) {
      const { repo, rev, task, code, contexts } = c
      if (createHash('sha256').update(JSON.stringify(contexts)).digest('hex') !== c.digest)
        throw Error('input drift')
      const before = 'Repository ' + repo + '. Task: ' + task + '\n'
      const prior =
        before +
        'Without looking at files, list existing behaviors you suspect may break. Use short technical terms. Return risk.'
      const header =
        before +
        'Act as maintainer. Edit index.js to implement the request and preserve other behavior. Output risk (one specific hidden regression risk), quote (one exact supporting fragment from the extra evidence or empty), then edits. Each edit replaces inclusive original 1-based line numbers start through end with JS body without line numbers. For insertion replace a line including its original text. Make minimal, non-overlapping edits. Do not output unchanged sections. Source of truth:\n' +
        code
          .split('\n')
          .map((x, j) => j + 1 + '|' + x)
          .join('\n') +
        '\nExtra evidence, possibly historical; verify against the current code:\n'
      const size = (await enc(header)).length + 310
      const order = 'ABCDE'
        .repeat(2)
        .slice(i % 5, (i % 5) + 5)
        .split('')
      for (const arm of ['prior', ...order]) {
        if (seen.has(rev + arm)) continue
        let context = '',
          content = prior
        if (arm !== 'prior') {
          const tokens = await enc(contexts[arm].slice(0, 4300))
          if (tokens.length < 310) throw Error('short input ' + rev + arm)
          context = await dec(tokens.slice(0, 305))
          content = header + context + '\nEnd.'
          let n = (await enc(content)).length
          if (n > size) throw Error('budget')
          content += ' .'.repeat(size - n)
          if ((await enc(content)).length !== size) throw Error('padding')
        }
        const props =
          arm === 'prior'
            ? { risk }
            : {
                risk,
                quote: { type: 'string', maxLength: 110 },
                edits: { type: 'array', items: patch, minItems: 1, maxItems: 7 },
              }
        const start = Date.now()
        const r = await post('/v1/chat/completions', {
          model: 'local',
          temperature: 0,
          seed: 39,
          max_tokens: arm === 'prior' ? 115 : 520,
          messages: [{ role: 'user', content }],
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'work',
              strict: true,
              schema: {
                type: 'object',
                properties: props,
                required: Object.keys(props),
                additionalProperties: false,
              },
            },
          },
        })
        const result = r.choices[0]
        let answer = null
        try {
          answer = JSON.parse(result.message.content)
        } catch {}
        const row = {
          rev,
          repo,
          arm,
          usage: r.usage,
          answer,
          context,
          ms: Date.now() - start,
          finish: result.finish_reason,
        }
        appendFileSync(file, JSON.stringify(row) + '\n')
        console.log(rev, arm, r.usage.prompt_tokens, r.usage.completion_tokens, row.finish, row.ms)
      }
    }
  },
  true,
)
