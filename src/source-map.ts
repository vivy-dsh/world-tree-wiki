import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join, posix, relative, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { isSensitiveText } from './vault/recall/sensitive.mjs'
import { fail } from './library.ts'

const extensions = ['.ts', '.tsx', '.js', '.jsx', '.mts', '.mjs', '.cjs', '.cts']
const allowed = (s: string) =>
  extensions.some((ext) => s.endsWith(ext)) && !s.endsWith('.min.js') && !s.endsWith('.d.ts')
function safe(path: string) {
  return (
    path.length < 300 &&
    !isSensitiveText(path) &&
    path
      .split('/')
      .every(
        (x) =>
          x &&
          !x.startsWith('.') &&
          !/^(node_modules|vendor|dist|target|out|build|coverage|secrets?|credentials?)$/i.test(x),
      )
  )
}
export function imports(path: string, body: string, files: Set<string>) {
  const links = [],
    unresolved = []
  const digest = createHash('sha256').update(body).digest('hex')
  const lines = body.split(/\r?\n/)
  let comment = false
  for (const [n, line] of lines.entries()) {
    const text = line.trim()
    if (comment || text.startsWith('/*')) {
      comment = !text.includes('*/')
      continue
    }
    const match =
      /^(?:import\s+(?:[^'"]+?\s+from\s*)?|export\s+[^'"]+?\s+from\s*|(?:.*?=\s*)?require\(\s*)['"](\.{1,2}\/[^'"]+)['"]/.exec(
        text,
      )
    if (!match) {
      if (/\b(?:import|require)\s*\(/.test(text) && !text.startsWith('//')) unresolved.push(n + 1)
      continue
    }
    const base = posix.join(posix.dirname(path), match[1])
    const candidates = [
      base,
      ...extensions.flatMap((ext) => [base + ext, base + '/index' + ext]),
      base.replace(/\.js$/, '.ts'),
    ]
    const target = candidates.find((k) => files.has(k))
    if (target && target !== path)
      links.push({ from: path, to: target, line: n + 1, digest, kind: 'import' })
    else unresolved.push(n + 1)
  }
  return { links, unresolved }
}
// Scan only on an explicit request. Keeping the result ephemeral avoids stale paths after revocation.
export function sourceMap(binding, query: string) {
  if (!binding || (!binding.code && !binding.git)) fail(403, '尚未授权项目来源')
  if (typeof query !== 'string' || query.length > 256) fail(400, '查询无效')
  const { root } = binding
  const files = new Map<string, string>(),
    links = [],
    unknown = []
  let limited = false,
    skipped = 0,
    bytes = 0,
    entries = 0
  function visit(folder: string, depth = 0) {
    if (depth > 18) {
      limited = true
      return
    }
    for (const item of readdirSync(folder, { withFileTypes: true })) {
      if (++entries > 10000 || files.size >= 2000 || bytes >= 16000000) {
        limited = true
        break
      }
      const path = folder + '/' + item.name
      const key = relative(root, path).split(sep).join('/')
      if (!safe(key) || item.isSymbolicLink()) continue
      if (item.isDirectory()) {
        visit(path, depth + 1)
        continue
      }
      if (!item.isFile() || !allowed(key)) continue
      const stat = statSync(path)
      if (
        stat.nlink !== 1 ||
        stat.size > 256000 ||
        relative(root, realpathSync.native(path)) !== key.split('/').join(sep)
      ) {
        skipped++
        continue
      }
      bytes += stat.size
      const data = readFileSync(path, 'utf8')
      if (isSensitiveText(data) || data.includes('\0')) {
        skipped++
        continue
      }
      files.set(key, data)
    }
  }
  if (binding.code) {
    try {
      visit(root)
    } catch {
      fail(409, '项目目录读取失败，请检查授权和文件状态')
    }
    const names = new Set(files.keys())
    for (const [path, data] of files) {
      const out = imports(path, data, names)
      for (const l of out.links) links.push(l)
      if (out.unresolved.length) unknown.push({ path, lines: out.unresolved.slice(0, 8) })
    }
  }
  const history = []
  if (binding.git) {
    const git = (args: string[]) =>
      execFileSync('git', ['--no-pager', '-c', 'core.fsmonitor=false', '-C', root, ...args], {
        encoding: 'utf8',
        timeout: 3500,
        maxBuffer: 2000000,
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
        env: {
          PATH: process.env.PATH,
          SystemRoot: process.env.SystemRoot,
          GIT_CONFIG_NOSYSTEM: '1',
          GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
          GIT_OPTIONAL_LOCKS: '0',
          GIT_NO_LAZY_FETCH: '1',
        },
      })
    try {
      if (relative(root, realpathSync.native(git(['rev-parse', '--show-toplevel']).trim()))) throw Error()
      for (const record of git([
        'log',
        '-50',
        '--no-ext-diff',
        '--no-textconv',
        '--no-renames',
        '--format=%x1e%H',
        '--name-only',
        '-z',
        'HEAD',
        '--',
      ]).split('\x1e')) {
        const [commit, ...paths] = record.split('\0')
        if (!/^[0-9a-f]{40,64}$/.test(commit)) continue
        const list = paths.map((x) => x.replace(/^\n/, '')).filter((x) => safe(x) && allowed(x))
        if (list.length >= 2 && list.length <= 20) history.push({ commit, paths: list, kind: 'cochange' })
      }
    } catch {
      fail(409, '无法读取本地 Git 历史，请确认项目根目录、Git 和提交记录')
    }
  }
  const q = query.trim().toLowerCase()
  const matches = (name: string) => name.toLowerCase().includes(q)
  const selected = links.filter((e) => matches(e.from) || matches(e.to))
  return {
    files: files.size,
    limited,
    skipped,
    unknown: unknown.filter((x) => matches(x.path)).slice(0, 20),
    total: selected.length,
    links: selected.slice(0, 80),
    history: history.filter((h) => h.paths.some(matches)).slice(0, 10),
  }
}
