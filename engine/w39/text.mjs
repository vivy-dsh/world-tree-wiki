import { local } from '../w28/local.mjs'
import { readFileSync, existsSync, appendFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { control } from './controls.mjs'
import { drafts } from './review.mjs'
const [, , dir, config] = process.argv
const cases = JSON.parse(readFileSync(join(dir, 'inputs.json'))),
  first = drafts(dir)
const file = join(dir, 'text.jsonl')
const rows = existsSync(file)
  ? readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((x) => JSON.parse(x))
  : []
function parse(text, code) {
  const risk = text.match(/^RISK: *(.*)$/im)?.[1] ?? ''
  const quote = text.match(/^QUOTE: *(.*)$/im)?.[1] ?? ''
  const edits = []
  const lines = code.split('\n')
  for (const m of text.matchAll(/^<{4,} SEARCH *\n([\s\S]*?)\n^={4,} *\n([\s\S]*?)^>{4,} REPLACE/gm)) {
    const search = m[1].split('\n').map((s) => s.trim())
    const found = lines.map((s, i) => i).filter((i) => search.every((s, j) => lines[i + j]?.trim() === s))
    if (found.length !== 1) return { risk, quote, edits: [] }
    edits.push({ start: found[0] + 1, end: found[0] + search.length, body: m[2].replace(/\n$/, '') })
  }
  if (edits.length !== (text.match(/^<{4,} SEARCH/gm)?.length ?? 0)) return { risk, quote, edits: [] }
  return { risk, quote, edits }
}
await local(
  config,
  async (post) => {
    const enc = async (content) =>
      (await post('/tokenize', { content, add_special: false, parse_special: false })).tokens
    for (const [i, c] of cases.entries()) {
      const header =
        'Edit index.js for ' +
        c.repo +
        '. Task: ' +
        c.task +
        ' Preserve unrelated behavior. Follow the output template exactly. Each search block must match whole unique lines of the original file. Include all retained lines in the replacement. Do not copy the template placeholders. Keep edits short, no Markdown. Output format:\nRISK: one specific existing behavior to preserve\nQUOTE: one verbatim supporting line from extra evidence\n<<<<<<< SEARCH\noriginal code lines\n=======\nreplacement code lines\n>>>>>>> REPLACE\nRepeat blocks as needed. Finish with DONE.\n\nindex.js:\n' +
        c.code +
        '\nExtra evidence (may be historical):\n'
      const size = (await enc(header)).length + 315
      for (const arm of 'ABCDEABCDE'.slice(i % 5, (i % 5) + 5)) {
        if (rows.some((r) => r.rev === c.rev && r.arm === arm)) continue
        const context = first(c.rev, arm).context
        let content = header + context + '\nNow output your patch.'
        content += ' .'.repeat(size - (await enc(content)).length)
        assert.equal((await enc(content)).length, size)
        const start = Date.now()
        const r = await post('/v1/chat/completions', {
          model: 'local',
          temperature: 0,
          seed: 39,
          max_tokens: 520,
          stop: ['\nDONE'],
          messages: [{ role: 'user', content }],
        })
        const raw = r.choices[0].message.content
        const row = {
          rev: c.rev,
          repo: c.repo,
          arm,
          context,
          raw,
          answer: r.choices[0].finish_reason === 'length' ? null : parse(raw, c.code),
          usage: r.usage,
          ms: Date.now() - start,
          finish: r.choices[0].finish_reason,
        }
        appendFileSync(file, JSON.stringify(row) + '\n')
        rows.push(row)
        console.log(c.rev, arm, row.usage.prompt_tokens, row.usage.completion_tokens, row.finish)
      }
      assert.equal(new Set(rows.filter((r) => r.rev === c.rev).map((r) => r.usage.prompt_tokens)).size, 1)
    }
    await control(post)
  },
  true,
)
