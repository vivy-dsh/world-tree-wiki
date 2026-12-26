import { createRequire } from 'node:module'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { tasks } from './tasks.mjs'
import { parse } from './blocks.mjs'
import { checks } from './checks.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright')
const root = process.argv[2],
  file = join(
    root,
    process.argv.includes('--text')
      ? 'text.jsonl'
      : process.argv.includes('--review')
        ? 'review.jsonl'
        : 'answers.jsonl',
  )
const rows = existsSync(file)
  ? readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((x) => JSON.parse(x))
  : []
if (process.argv.includes('--text'))
  rows.push(
    ...readFileSync(join(root, 'review.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((x) => JSON.parse(x))
      .filter((r) => r.arm === 'prior'),
  )
const browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true })
try {
  const ctx = await browser.newContext({ offline: true, serviceWorkers: 'block' })
  await ctx.route('**/*', (route) => route.abort())
  const page = await ctx.newPage()
  await page.setContent(
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; worker-src blob:; connect-src \'none\'">',
  )
  async function run(code, args) {
    const source =
      'const module={exports:{}};\n' +
      code.replace('export default function', 'module.exports = function') +
      '\n;const fun=module.exports;postMessage([' +
      args
        .map((a) => '(()=>{try{return fun(' + a + ')}catch(e){return e.name+":"+e.message}})()')
        .join(',') +
      '])'
    return page.evaluate(
      (text) =>
        new Promise((resolve) => {
          const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }))
          const w = new Worker(url),
            finish = (v) => {
              clearTimeout(timer)
              w.terminate()
              URL.revokeObjectURL(url)
              resolve(v)
            },
            timer = setTimeout(() => finish(null), 1500)
          w.onerror = () => finish(null)
          w.onmessage = (e) => finish(e.data)
        }),
      source,
    )
  }
  for (const [repo, rev] of tasks) {
    const git = (version) =>
      execFileSync('git', ['-C', join(root, repo), 'show', version + ':index.js'], {
        encoding: 'utf8',
      }).trimEnd()
    const [goal, guard, cue] = checks[rev],
      args = [...goal, ...guard],
      code = git(rev + '^')
    const expected = await run(git(rev), args),
      base = await run(code, args)
    assert.ok(expected && base && JSON.stringify(base) !== JSON.stringify(expected), rev)
    assert.deepEqual(base.slice(goal.length), expected.slice(goal.length), rev)
    const controls = {
      '6f12d6d': ['"foo-bar",{pascalCase:true}', 'FooBar'],
      '79b9a64': ['["Foo","Bar"]', 'fooBar'],
      '17863db': ['-13,{signed:true}', '-13 B'],
      b637640: ['1337n,{space:false}', '1.34kB'],
      '0c0be82': ['"x",0', 'x'],
      '55fb1b1': ['"a\\n\\nb",0,{includeEmptyLines:true}', 'a\n\nb'],
      b8a3e65: ['"A2B"', 'a2_b'],
      d8f982a: ['"fooBar",{separator:""}', 'foobar'],
    }
    const [control, value] = controls[rev]
    assert.deepEqual(await run(code, [control]), [value], rev)
    const group = rows.filter((r) => r.rev === rev)
    for (const r of group) {
      if (process.argv.includes('--fences') && r.raw && r.finish === 'stop') {
        const normalized = r.raw.replace(/^```(?:js|javascript)? *\r?\n([\s\S]*?)\r?\n``` *$/gim, '$1')
        r.answer = parse(normalized, code)
      }
      r.noticed = cue.test(r.answer?.risk ?? '')
      if (r.arm === 'prior') continue
      let lines = code.split('\n'),
        limit = lines.length,
        valid = true
      const edits = r.answer?.edits ?? []
      if (!edits.length) valid = false
      for (const { start, end, body } of edits.sort((a, b) => b.start - a.start)) {
        if (
          !(
            Number.isInteger(start) &&
            Number.isInteger(end) &&
            start > 0 &&
            end >= start &&
            end <= limit &&
            typeof body === 'string'
          )
        ) {
          valid = false
          break
        }
        lines.splice(start - 1, end - start + 1, body)
        limit = start - 1
      }
      const actual = valid ? await run(lines.join('\n'), args) : null
      r.valid = Array.isArray(actual) && actual.length === args.length
      r.goal = r.valid && goal.every((_, i) => actual[i] === expected[i])
      r.guard = r.valid && guard.every((_, i) => actual[goal.length + i] === expected[goal.length + i])
      r.pass = r.goal && r.guard
      r.cited =
        r.noticed &&
        r.answer?.quote?.trim().length >= 6 &&
        r.context.includes(r.answer.quote.trim()) &&
        cue.test(r.answer.quote)
    }
    console.log(
      rev,
      'validated',
      goal.length,
      guard.length,
      group.map((x) => x.arm + ':' + Number(!!x.pass)).join(' '),
    )
  }
  if (rows.length)
    writeFileSync(
      join(
        root,
        process.argv.includes('--text')
          ? process.argv.includes('--fences')
            ? 'fences.json'
            : 'textgraded.json'
          : process.argv.includes('--review')
            ? 'regraded.json'
            : 'graded.json',
      ),
      JSON.stringify(rows, null, 2),
    )
} finally {
  await browser.close()
}
