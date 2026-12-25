// Git blob IDs are paired with paths so renames and omissions are visible.
// Expected digest computed from the upstream tree, before local staging.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const expected = '4fb5e302b077b1f4f9138d6791ef7e93ad9001ff711750faf3ac2901d5fecb11'
const cwd = fileURLToPath(new URL('./weknora/', import.meta.url))
const rows = execFileSync('git', ['ls-files', '--stage', '-z', '.'], {
  cwd,
  encoding: 'utf8',
  maxBuffer: 8 * 1024 * 1024,
})
  .split('\0')
  .filter(Boolean)
  .map((row) => {
    const [header, path] = row.split('\t')
    return header.split(' ')[1] + '  ' + path + '\n'
  })
  .sort()
const digest = createHash('sha256').update(rows.join('')).digest('hex')
console.log(rows.length, digest)
if (digest !== expected) throw Error('WeKnora index differs from the pinned selection')
execFileSync('git', ['diff', '--quiet', '--', '.'], { cwd })
