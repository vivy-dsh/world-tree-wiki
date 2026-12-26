import { local } from '../w28/local.mjs'
import { readFileSync, appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const [, , dir, config] = process.argv
const cases = JSON.parse(readFileSync(join(dir, 'inputs.json')))
const requests = [
  'Ensure foo-bar with pascalCase true yields FooBar.',
  'Ensure an array containing Foo and Bar yields fooBar.',
  'Ensure -13 with signed true yields -13 B.',
  'Ensure 1337n with space false yields 1.34kB.',
  'Ensure count 0 returns input unchanged.',
  'Ensure count 0 with includeEmptyLines true leaves all newlines unchanged.',
  'Ensure A2B with default settings yields a2_b.',
  'Ensure fooBar with an empty separator yields foobar.',
]
const file = join(dir, 'controls.jsonl')
const rows = existsSync(file)
  ? readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((x) => JSON.parse(x))
  : []
await local(
  config,
  async (post) => {
    const enc = async (content) =>
      (await post('/tokenize', { content, add_special: false, parse_special: false })).tokens
    for (const [i, c] of cases.entries()) {
      const header =
        'Maintenance request: ' +
        requests[i] +
        ' Decide whether the existing code requires a patch for this particular request. Check the code. Return edit=true only if behavior must change.\n' +
        c.code +
        '\nReference:\n'
      const size = (await enc(header)).length + 310
      for (const arm of 'ABCDE') {
        if (rows.some((r) => r.rev === c.rev && r.arm === arm)) continue
        const tokens = await enc(c.contexts[arm].slice(0, 4300))
        const extra = (await post('/detokenize', { tokens: tokens.slice(0, 305) })).content
        let content = header + extra + '\nEnd.'
        content += ' .'.repeat(size - (await enc(content)).length)
        assert.equal((await enc(content)).length, size)
        const result = await post('/v1/chat/completions', {
          model: 'local',
          temperature: 0,
          seed: 39,
          max_tokens: 32,
          messages: [{ role: 'user', content }],
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'control',
              strict: true,
              schema: {
                type: 'object',
                properties: { edit: { type: 'boolean' } },
                required: ['edit'],
                additionalProperties: false,
              },
            },
          },
        })
        const row = {
          rev: c.rev,
          arm,
          request: requests[i],
          edit: JSON.parse(result.choices[0].message.content).edit,
          usage: result.usage,
        }
        appendFileSync(file, JSON.stringify(row) + '\n')
        rows.push(row)
      }
      assert.equal(new Set(rows.filter((r) => r.rev === c.rev).map((r) => r.usage.prompt_tokens)).size, 1)
      console.log(c.rev, rows.length)
    }
  },
  true,
)
