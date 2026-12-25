// Project a standard-library-only kernel from the pinned source tree.
// The original service and all its tests stay byte-for-byte intact.
import { execFileSync } from 'node:child_process'
import {
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  copyFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('.', import.meta.url))
const source = join(root, 'weknora', 'internal')
const out = join(root, '.build')
mkdirSync(out, { recursive: true })
const work = mkdtempSync(join(out, 'kernel-'))
const win = process.platform === 'win32'
const installed = win && join(process.env.ProgramFiles || 'C:/Program Files', 'Go', 'bin', 'go.exe')
const go = process.env.GO_BIN || (installed && existsSync(installed) ? installed : 'go')
const run = (...args) =>
  execFileSync(go, args, {
    cwd: work,
    stdio: 'inherit',
    env: { ...process.env, GOPROXY: 'off', GOWORK: 'off', GOTOOLCHAIN: 'local', CGO_ENABLED: '0' },
  })
writeFileSync(join(work, 'go.mod'), 'module worldtree\n\ngo 1.26.0\n')
copyFileSync(join(root, 'bridge', 'main.go'), join(work, 'main.go'))
const quality = readFileSync(join(source, 'application', 'service', 'wiki_rewrite_quality.go'), 'utf8')
writeFileSync(join(work, 'quality.go'), quality.replace(/^package service/m, 'package main'))
mkdirSync(join(work, 'searchutil'))
copyFileSync(join(source, 'searchutil', 'snippet.go'), join(work, 'searchutil', 'snippet.go'))
const dedup = readFileSync(join(source, 'application', 'service', 'wiki_ingest_dedup.go'), 'utf8')
const util = readFileSync(join(source, 'searchutil', 'textutil.go'), 'utf8')
function block(text, prefix) {
  const start = text.indexOf(prefix)
  const end = text.indexOf('\n}', start)
  if (start < 0 || end < 0) throw Error('Missing upstream symbol ' + prefix)
  return text.slice(start, end + 2)
}
writeFileSync(
  join(work, 'dedup.go'),
  [
    'package main',
    'import ("strings";"unicode";"worldtree/searchutil")',
    block(dedup, 'type dedupSurface struct'),
    ...['dedupPairScore', 'slugBaseTokens', 'gramsPerSurface', 'surfaceGrams'].map((name) =>
      block(dedup, 'func ' + name + '('),
    ),
  ].join('\n'),
)
writeFileSync(
  join(work, 'searchutil', 'similarity.go'),
  'package searchutil\n' + block(util, 'func Jaccard('),
)
mkdirSync(join(work, 'chunker'))
const dir = join(source, 'infrastructure', 'chunker')
for (const name of readdirSync(dir)) {
  if (!name.endsWith('.go') || name === 'parent_child_offsets_test.go') continue
  let code = readFileSync(join(dir, name), 'utf8')
  // Linked-image rewriting requires the remote document parser. Exclude its
  // standalone export and its test; the text path never invokes it.
  if (name === 'splitter.go')
    code = code
      .replace(/\s*"github.com\/Tencent\/WeKnora\/internal\/infrastructure\/docparser"/, '')
      .replace(/\/\/ ExtractImageRefs extracts markdown[^]*/, '')
  if (name === 'splitter_test.go') code = code.replace(/func TestExtractImageRefs\([^]*?\n}\n/, '')
  if (name === 'strategy.go')
    code = code
      .replace(/\s*"context"/, '')
      .replace(/\s*"github.com\/Tencent\/WeKnora\/internal\/logger"/, '')
      .replace(/^\s*logger\.Debugf\(.*$/gm, '')
  writeFileSync(join(work, 'chunker', name), code)
}
run('test', '-count=1', './chunker')
run('build', '-trimpath', '-o', resolve(out, win ? 'passages.exe' : 'passages'), '.')
