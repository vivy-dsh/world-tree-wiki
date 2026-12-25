import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fail } from './library.mjs'

const path = fileURLToPath(
  new URL('../engine/.build/passages' + (process.platform === 'win32' ? '.exe' : ''), import.meta.url),
)
export function kernelReady() {
  return existsSync(path)
}

// Page text stays on stdin; the executable receives no filesystem paths or service keys.
export function passages(body, query, check = false, identities = {}) {
  if (!kernelReady()) fail(503, '本地文本内核尚未构建')
  return new Promise((resolve, reject) => {
    const child = execFile(
      path,
      [],
      {
        env: { SystemRoot: process.env.SystemRoot ?? '' },
        windowsHide: true,
        timeout: 10000,
        maxBuffer: 8 * 1024 * 1024,
        encoding: 'utf8',
      },
      (error, stdout) => {
        if (error) return reject(error)
        try {
          resolve(JSON.parse(stdout))
        } catch (e) {
          reject(e)
        }
      },
    )
    child.stdin.on('error', reject)
    child.stdin.end(JSON.stringify({ body, query, check, ...identities }))
  })
}
