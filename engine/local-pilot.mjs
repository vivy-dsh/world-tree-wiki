import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
const probe = createServer()
probe.listen(0, '127.0.0.1')
await once(probe, 'listening')
const port = String(probe.address().port)
probe.close()
await once(probe, 'close')
const base = 'http://127.0.0.1:' + port
const server = spawn(
  process.env.LLAMA_BINARY,
  [
    '--host',
    '127.0.0.1',
    '--port',
    port,
    '-m',
    process.env.LLAMA_GGUF,
    '-c',
    '8192',
    '-np',
    '1',
    '-t',
    '4',
    '--reasoning',
    'off',
    '--no-webui',
  ],
  { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
)
let recent = ''
server.stderr.on('data', (chunk) => (recent = (recent + chunk).slice(-800)))
try {
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw Error(recent)
    if (
      await fetch(base + '/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break
    if (i === 119) throw Error('Model startup timeout')
    await wait(500)
  }
  process.env.WORLD_TREE_CHAT_URL = base + '/v1/chat/completions'
  process.env.WORLD_TREE_MODEL = process.env.LLAMA_GGUF.split(/[\\/]/).at(-1)
  await import(process.argv[2] === 'evaluation' ? './evaluate.mjs' : './pilot.mjs')
} finally {
  server.kill()
}
