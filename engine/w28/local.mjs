import fs from 'node:fs'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
export async function local(conf, fn, gpu = false) {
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
      gpu ? '99' : '0',
      '-np',
      '1',
      '-t',
      '4',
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
      signal: AbortSignal.timeout(120000),
    })
    if (!res.ok) throw Error(path + ' ' + res.status)
    return res.json()
  }
  try {
    for (let i = 0; i < 240; i++) {
      if (c.exitCode !== null) throw Error('model exited')
      if (
        await fetch(endpoint + '/health')
          .then((r) => r.ok)
          .catch(() => false)
      )
        return await fn(post)
      await delay(250)
    }
    throw Error('startup timeout')
  } finally {
    if (c.exitCode === null) c.kill()
  }
}
