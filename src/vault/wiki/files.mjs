import fs from 'node:fs'
import fswin from 'fswin'
import { createHash } from 'node:crypto'
import { dirname, isAbsolute, resolve, relative, sep } from 'node:path'
import { isSensitiveText } from '../recall/sensitive.mjs'

export const hash = bytes => createHash('sha256').update(bytes).digest('hex')
export function check(ok, code = 'forbidden', message = '文档或目录不在可用范围内') {
  if (!ok) throw Object.assign(new Error(message), { code })
}

const excluded = new Set(['node_modules', '$recycle.bin', 'system volume information', '__macosx'])
const invalid = s => !s || s.startsWith('.') || /[. ]$|[\\/:*?"<>|\u0000-\u001f]/u.test(s) ||
  /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\s*\.|$)/i.test(s) || excluded.has(s.toLowerCase())

export function pagePath(path) {
  check(typeof path === 'string' && path.isWellFormed() && path.length <= 1024 &&
    !path.split('/').some(invalid) && /\.md$/i.test(path) && !isSensitiveText(path),
  'invalid_path', '请选择库内有效的 Markdown 相对路径')
  return path
}

// Dirent does not expose Windows hidden/system bits or every reparse tag.
function visible(file) {
  if (process.platform !== 'win32') return true
  const attr = fswin.getAttributesSync(file)
  check(attr, 'unavailable', '无法检查文件可见性')
  return !attr.IS_HIDDEN && !attr.IS_SYSTEM && !attr.IS_REPARSE_POINT
}

// Compare canonical roots as file-system paths, not string prefixes. Reject redirected
// parents even when they currently point somewhere inside the selected tree.
export function vaultFiles(root, home) {
  check(typeof root === 'string' && isAbsolute(root) && typeof home === 'string' && isAbsolute(home))
  // Windows frequently supplies the user directory in 8.3 notation. Expand
  // aliases only after verifying the caller didn't select a junction.
  for (let part = resolve(root); part !== dirname(part); part = dirname(part)) {
    check(!fs.lstatSync(part).isSymbolicLink())
  }
  const base = fs.realpathSync.native(resolve(root))
  const initial = fs.lstatSync(base)
  check(initial.isDirectory() && !initial.isSymbolicLink() && visible(base))
  fs.mkdirSync(home, {recursive:true,mode:0o700})
  const privateDir = resolve(fs.realpathSync.native(home), 'wiki')
  const outside = rel => isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)
  check(outside(relative(base, privateDir)) && outside(relative(privateDir, base)) &&
    !fs.lstatSync(privateDir, {throwIfNoEntry:false})?.isSymbolicLink(), 'forbidden', '私有 Wiki 目录与文档库不能重叠')
  const verifyRoot = () => {
    const live = fs.lstatSync(base)
    check(live.isDirectory() && !live.isSymbolicLink() && live.dev === initial.dev &&
      live.ino === initial.ino && visible(base) && relative(base, fs.realpathSync.native(base)) === '',
    'unavailable', '文档库已断开或位置发生变化')
  }

  function resolveFile(path, mkdir = false) {
    verifyRoot()
    const parts = pagePath(path).split('/')
    let current = base
    for (const [i, part] of parts.entries()) {
      current = resolve(current, part)
      const last = i === parts.length - 1
      let s = fs.lstatSync(current, { throwIfNoEntry: false })
      if (!s && last) return current
      if (!s && mkdir === true) {
        fs.mkdirSync(current)
        s = fs.lstatSync(current)
      }
      check(s && !s.isSymbolicLink() && (last ? s.isFile() && s.nlink === 1 : s.isDirectory()))
      check(visible(current) && relative(current, fs.realpathSync.native(current)) === '')
    }
    return current
  }

  function readFile(path) {
    const file = resolveFile(path)
    const first = fs.lstatSync(file)
    check(first.isFile() && first.nlink === 1 && !first.isSymbolicLink())
    const descriptor = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0))
    try {
      const before = fs.fstatSync(descriptor)
      check(before.ino === first.ino && before.dev === first.dev && before.nlink === 1)
      const bytes = fs.readFileSync(descriptor)
      const after = fs.lstatSync(resolveFile(path))
      check(before.ino === after.ino && before.dev === after.dev && before.size === bytes.length &&
        before.ctimeMs === after.ctimeMs && before.mtimeMs === after.mtimeMs, 'conflict', '文件正在修改，请刷新')
      const text = bytes.toString('utf8')
      check(!text.includes('\0') && bytes.equals(Buffer.from(text)) && !isSensitiveText(text))
      return { path, text, rev: hash(bytes) }
    } finally { fs.closeSync(descriptor) }
  }

  function *walk(folder = '', onDirectory = undefined) {
    const abs = resolve(base, folder)
    verifyRoot()
    check(relative(abs, fs.realpathSync.native(abs)) === '')
    onDirectory?.(abs)
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || invalid(entry.name)) continue
      const path = folder ? folder + '/' + entry.name : entry.name
      if (entry.isDirectory() && visible(resolve(abs, entry.name))) yield* walk(path,onDirectory)
      else if (entry.isFile() && /\.md$/i.test(entry.name)) yield path
    }
  }
  return { base, resolveFile, readFile, walk, verifyRoot }
}
