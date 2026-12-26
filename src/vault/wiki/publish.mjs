import fs from 'node:fs'
import { dirname, join } from 'node:path'
import childProcess from 'node:child_process'

export function fail(code) {
  throw Object.assign(new Error(code), { code })
}

const stat = path => fs.lstatSync(path, { bigint: true, throwIfNoEntry: false })
const identity = s => `${s.dev}:${s.ino}`

// Check the open handle too. A successful path check alone does not identify
// the file from which bytes were read. Buffer.toString preserves the UTF-8 BOM.
export function snapshot(file) {
  const entry = stat(file)
  if (!entry) return { text: null, id: null }
  if (!entry.isFile() || entry.nlink !== 1n) fail('forbidden')
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0))
  try {
    const opened = fs.fstatSync(fd, { bigint: true })
    if (identity(opened) !== identity(entry) || opened.nlink !== 1n) fail('conflict')
    const bytes = fs.readFileSync(fd)
    const text = bytes.toString('utf8')
    if (text.includes('\0') || !bytes.equals(Buffer.from(text))) fail('invalid_utf8')
    const end = fs.fstatSync(fd, { bigint: true })
    const last = stat(file)
    if (!last || last.nlink !== 1n || identity(last) !== identity(entry) || end.ctimeNs !== opened.ctimeNs ||
      end.mtimeNs !== opened.mtimeNs || end.size !== BigInt(bytes.length)) fail('conflict')
    return { text, id: identity(entry) }
  } finally {
    fs.closeSync(fd)
  }
}

export function locations(dir, file, token) {
  if (!/^[0-9a-f-]{36}$/.test(token)) fail('unavailable')
  const parent = dirname(file)
  const backup = join(dir, token + '.bak')
  const local = stat(parent).dev === stat(dir).dev
  return {
    file, backup,
    stage: join(parent, '.wiki-' + token + '.tmp'),
    displaced: local ? backup : join(parent, '.wiki-' + token + '.old'),
  }
}

export function stageFile(stage, text) {
  fs.writeFileSync(stage, text, { flag: 'wx', flush: true, mode: 0o600 })
  const next = snapshot(stage)
  if (next.text !== text) fail('unavailable')
  return next.id
}

// No command interpolation. File.Move refuses to overwrite an existing name.
// A same-volume File.Replace keeps the actual file displaced by the OS, even
// if an editor saved it during PowerShell startup. Check reparse points again
// in the child because process startup can be considerably slower than I/O.
const windowsPublish = `
$ErrorActionPreference = 'Stop'
$p = [IO.Path]::GetDirectoryName($env:WIKI_FILE)
while ($p) {
  if ([IO.File]::GetAttributes($p) -band [IO.FileAttributes]::ReparsePoint) { exit 2 }
  $p = [IO.Path]::GetDirectoryName($p)
}
if ($env:WIKI_ACTION -ne 'create' -and
    ([IO.File]::GetAttributes($env:WIKI_FILE) -band [IO.FileAttributes]::ReparsePoint)) { exit 2 }
if ($env:WIKI_ACTION -ne 'remove' -and
    ([IO.File]::GetAttributes($env:WIKI_STAGE) -band [IO.FileAttributes]::ReparsePoint)) { exit 2 }
switch ($env:WIKI_ACTION) {
  'create' { [IO.File]::Move($env:WIKI_STAGE, $env:WIKI_FILE) }
  'replace' { [IO.File]::Replace($env:WIKI_STAGE, $env:WIKI_FILE, $env:WIKI_OLD) }
  'remove' { [IO.File]::Move($env:WIKI_FILE, $env:WIKI_OLD) }
}
`

export function publish({ file, stage, displaced }, { before, after }) {
  if (stat(displaced)) fail('conflict')
  if (process.platform !== 'win32') {
    // Node has no portable atomic rename-with-backup. Never substitute
    // read-then-rename for ReplaceFile. An exclusive new link is safe.
    if (before === null) {
      fs.linkSync(stage, file)
      fs.unlinkSync(stage)
    } else if (after === null) {
      fs.renameSync(file, displaced)
    } else fail('unsupported')
    return
  }
  const action = before === null ? 'create' : after === null ? 'remove' : 'replace'
  const exe = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const result = childProcess.spawnSync(exe, ['-NoProfile', '-NonInteractive', '-Command', windowsPublish], {
    windowsHide: true, stdio: 'ignore', timeout: 30000,
    env: { ...process.env, WIKI_ACTION: action, WIKI_FILE: file, WIKI_STAGE: stage, WIKI_OLD: displaced },
  })
  if (result.status !== 0) fail('unavailable')
}

// ReplaceFile requires the old name on the target volume. If the history
// directory is elsewhere, verify the private copy before retiring that name.
// A crash in this step leaves either one or both copies for reconciliation.
export function readDisplaced({ backup, displaced }, onCopy) {
  if (displaced === backup || !stat(displaced)) return snapshot(backup)
  const actual = snapshot(displaced)
  if (!stat(backup)) fs.writeFileSync(backup, actual.text, { flag: 'wx', flush: true, mode: 0o600 })
  const copy = snapshot(backup)
  if (copy.text !== actual.text) fail('conflict')
  onCopy(actual, copy)
  const last = snapshot(displaced)
  if (last.id !== actual.id || last.text !== actual.text) fail('conflict')
  fs.unlinkSync(displaced)
  return actual
}
