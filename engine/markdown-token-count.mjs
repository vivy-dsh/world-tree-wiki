// No generation. Use the same local chat template and tokenizer as the compiler.
import fs from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { messages, segments, candidates, selectionMessages } from '../dist/src/extract.js'
import { split } from '../dist/src/split.js'
const [folder, conf, mode] = process.argv.slice(2)
if (!folder || !conf) throw Error('Pass stress result directory and trusted local llama configuration')
const { binary, weights } = JSON.parse(fs.readFileSync(conf))
if (!/llama-server(\.exe)?$/i.test(binary) || !weights.endsWith('.gguf'))
  throw Error('Expected trusted llama-server + GGUF')
const probe = createServer()
probe.listen(0, '127.0.0.1')
await once(probe, 'listening')
const port = probe.address().port
probe.close()
await once(probe, 'close')
const env = { LLAMA_API_KEY: randomUUID() }
for (const name of ['SystemRoot', 'PATH', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'LOCALAPPDATA'])
  if (process.env[name]) env[name] = process.env[name]
const c = spawn(
  binary,
  [
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
    '-m',
    weights,
    '-c',
    '8192',
    '-ngl',
    '0',
    '-np',
    '1',
    '-t',
    '2',
    '--reasoning',
    'off',
    '--no-webui',
  ],
  { windowsHide: true, env, stdio: 'ignore' },
)
const endpoint = 'http://127.0.0.1:' + port
async function post(path, body) {
  const res = await fetch(endpoint + path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.LLAMA_API_KEY },
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
  if (!res.ok) throw Error(path + ' ' + res.status)
  return res.json()
}
async function count(raw) {
  const batches = segments(split(raw).passages.map((c) => ({ text: c.text, handle: '' })))
  const totals = []
  for (const b of batches) {
    const { prompt } = await post('/apply-template', {
      messages: candidates(b).length ? selectionMessages(candidates(b)) : messages(b),
      add_generation_prompt: true,
      enable_thinking: false,
    })
    if (typeof prompt !== 'string') throw Error('template')
    const { tokens } = await post('/tokenize', {
      content: prompt,
      add_special: true,
      parse_special: true,
    })
    totals.push(tokens.length)
  }
  return totals
}
try {
  for (let i = 0; i < 240; i++) {
    if (c.exitCode !== null) throw Error('server exited')
    if (
      await fetch(endpoint + '/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break
    await delay(250)
  }
  const file = (p) => fs.readFileSync(join(folder, 'vault', p), 'utf8')
  const samples = [
    'docs/core-guidelines/data-exchange.zh.md',
    'docs/upgrade-guide/v0.2.2-rc.5/compaction-summary-preview/guide.zh.md',
    'docs/upgrade-guide/v0.2.2-rc.2/deepseek-files-timeout/guide.zh.md',
    'docs/upgrade-guide/v0.2.1-alpha.4/session-model-selection/guide.zh.md',
    ...['acp', 'attachment', 'boot', 'bundle'].map((d) => 'packages/' + d + '/README.zh.md'),
  ]
  for (const p of samples) console.log(p, await count(file(p)))
  if (mode === 'all') {
    const omit = new Set(
      JSON.parse(fs.readFileSync(join(folder, 'excluded.json'))).map((x) => x.replaceAll('\\', '/')),
    )
    const paths = fs
      .readdirSync(join(folder, 'vault'), { recursive: true })
      .map((x) => x.replaceAll('\\', '/'))
      .filter((p) => p.endsWith('.md') && !omit.has(p) && !p.split('/').some((s) => s.startsWith('.')))
    let total = 0,
      calls = 0,
      over = 0,
      done = 0
    async function next() {
      while (paths.length) {
        const p = paths.pop(),
          batches = await count(file(p))
        const n = batches.reduce((a, b) => a + b, 0)
        if (batches.length > 12 || n > 32000) over++
        total += n
        calls += batches.length
        if (++done % 500 === 0) console.log({ done, total, calls })
      }
    }
    await Promise.all([next(), next(), next()])
    console.log(JSON.stringify({ done, total, calls, over }))
  }
} finally {
  if (c.exitCode === null) c.kill()
}
