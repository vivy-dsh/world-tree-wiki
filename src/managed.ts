import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { basename, isAbsolute } from 'node:path'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'

// Trusted deployment settings live alongside the installed bundle, outside the editable library.
export function managed(file = new URL('../../llama.local.json', import.meta.url)) {
  if (!existsSync(file)) return null
  const { binary, weights } = JSON.parse(readFileSync(file, 'utf8'))
  if (
    ![binary, weights].every((p) => typeof p === 'string' && isAbsolute(p) && existsSync(p)) ||
    !/^llama-server(\.exe)?$/.test(basename(binary)) ||
    !weights.endsWith('.gguf')
  )
    throw Error('本地编纂模型配置无效')
  let child,
    ready,
    closed = false,
    idle,
    users = 0
  function stop() {
    clearTimeout(idle)
    const p = child
    child = ready = null
    if (p && p.exitCode === null) p.kill()
  }
  async function launch() {
    const probe = createServer()
    probe.listen(0, '127.0.0.1')
    await once(probe, 'listening')
    const address = probe.address()
    probe.close()
    await once(probe, 'close')
    if (closed || !address || typeof address === 'string') throw Error('模型启动已取消')
    const port = address.port
    const base = 'http://127.0.0.1:' + port
    const key = randomUUID()
    const env = { LLAMA_API_KEY: key }
    for (const name of ['SystemRoot', 'PATH', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'LOCALAPPDATA'])
      if (process.env[name]) env[name] = process.env[name]
    const p = (child = spawn(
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
        '4',
        '--reasoning',
        'off',
        '--no-webui',
      ],
      { env, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
    ))
    let log = '',
      failed = false
    p.stderr.on('data', (b) => {
      log = (log + b).slice(-4096)
    })
    p.on('error', () => {
      failed = true
    })
    p.on('exit', () => {
      if (child === p) child = ready = null
    })
    for (let i = 0; i < 900 && child === p && !failed; i++) {
      if (log.includes('listening on ' + base)) return { base, key, p }
      await sleep(100)
    }
    throw Error('本地模型启动失败')
  }
  return {
    selectEvidence:true,name: basename(weights),
    cacheKey: JSON.stringify([weights, statSync(weights).mtimeMs, statSync(binary).mtimeMs]),
    close() {
      closed = true
      stop()
    },
    async request(options: RequestInit) {
      users++
      clearTimeout(idle)
      try {
        if (closed) throw Error('模型已停止')
        options.signal?.throwIfAborted()
        const boot = (ready ??= launch())
        const { base, key, p } = await boot.catch((e) => {
          if (ready === boot) stop()
          throw e
        })
        options.signal?.throwIfAborted()
        if (p !== child || p.exitCode !== null) throw Error('模型进程已退出')
        const headers = new Headers(options.headers)
        headers.set('authorization', 'Bearer ' + key)
        const response = await fetch(base + '/v1/chat/completions', {
          ...options,
          headers,
          redirect: 'error',
        })
        const data = await response.arrayBuffer()
        return new Response(data, {
          status: response.status,
          headers: { 'content-type': 'application/json' },
        })
      } finally {
        if (--users === 0 && !closed) idle = setTimeout(stop, 90000).unref()
      }
    },
  }
}
