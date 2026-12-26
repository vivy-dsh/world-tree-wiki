import fs from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import Database from '../database.mjs'
import { check, hash, pagePath, vaultFiles } from './files.mjs'
import { parsePage } from './parse.mjs'
import { openIndex } from './store.mjs'
import { openHistory } from './history.mjs'
import { editSection, newText, sameAnchor, validateText } from './edit.mjs'

const PAGE_SIZE = 8192

function privateFile(file) {
  const stat = fs.lstatSync(file, {throwIfNoEntry:false})
  check(!stat || (stat.isFile() && stat.nlink === 1))
  return stat
}

// Only a positively identified corrupt *derived* database can be replaced.
// Keep the original and sidecars together for inspection. Never touch history.
function openDerivedIndex(dir, vaultId) {
  const file = join(dir, 'index.sqlite')
  const files = ['', '-journal', '-wal', '-shm'].map(s => file + s)
  files.forEach(privateFile)
  try { return openIndex({file, vaultId}) } catch (error) {
    if (!error.corrupt) throw error
    const quarantine = join(dir, 'damaged-' + randomUUID())
    fs.mkdirSync(quarantine, {mode:0o700})
    for (const f of files) {
      if (privateFile(f)) fs.renameSync(f, join(quarantine, 'index.sqlite' + f.slice(file.length)))
    }
    return openIndex({file, vaultId})
  }
}

/** One local Markdown root. Never import the memory store, DSH or an embedding provider here. */
export function openWiki({ home, root, binding, vaultId, epoch = '', writable = false, guard = () => {} } = {}) {
  check([binding?.subject, binding?.workspace].every(x => typeof x === 'string' && x.trim()))
  const scope = Object.freeze({ subject: binding.subject, workspace: binding.workspace })
  check(guard() !== false)
  const files = vaultFiles(root, home)
  vaultId ??= hash(files.base).slice(0, 24)
  check(typeof vaultId === 'string' && vaultId.length > 0 && vaultId.length <= 128)
  const key = hash(JSON.stringify([scope, vaultId, files.base]))
  const dir = join(home, 'wiki', key)
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  check(!fs.lstatSync(dir).isSymbolicLink())
  privateFile(join(dir, 'access.sqlite'))
  const lease = new Database(join(dir, 'access.sqlite'), { timeout: 0 })
  let index, journal, closed = false
  let pages = new Map()
  const canWrite = writable === true
  function ready() {
    check(!closed, 'closed', '文档库已关闭')
    check(guard() !== false)
    try { files.verifyRoot() } catch { check(false, 'unavailable', '无法访问该文档库，请检查目录') }
  }
  function writing() {
    ready()
    check(canWrite, 'forbidden', '当前文档库只读')
  }
  function close() {
    if (closed) return
    closed = true
    pages.clear()
    try { journal?.close() } finally {
      try { index?.close() } finally { lease.close() }
    }
  }
  try {
    lease.exec('BEGIN IMMEDIATE')
    index = openDerivedIndex(dir, vaultId)
    if (canWrite) journal = openHistory({
      dir: join(dir, 'history'), resolveFile: files.resolveFile, guard: writing,
      validateRevert(path, preview) {
        sync()
        if (preview !== null) validatePage(path, preview)
      },
    })
  } catch (e) {
    close()
    throw e
  }

  // Reconcile at access time. A failed traversal must never be interpreted as deletion.
  function sync({ full = false } = {}) {
    ready()
    const next = new Map()
    let errors = 0
    try {
      for (const path of files.walk()) {
        try {
          const page = files.readFile(path)
          const existing = pages.get(path)
          page.parsed = !full && existing?.rev === page.rev ? existing.parsed : parsePage(path, page.text)
          next.set(path, page)
        } catch (error) {
          // A transient read failure is not proof of deletion. In particular,
          // never promote the other half of a duplicate ID to a writable page.
          if (!['forbidden','invalid_path','invalid_markdown'].includes(error.code)) throw error
          if (error.code === 'invalid_markdown') errors++
        }
      }
    } catch {
      check(false, 'unavailable', '目录枚举未完成，请重新连接文档库')
    }
    ready()
    const info = index.sync([...next.values()], {full: full === true})
    pages = next
    return { configured: true, available: true, writable: canWrite, vaultId,
      pages: pages.size, errors: errors + (info?.errors ?? 0), degraded: !!info?.degraded }
  }

  function diagnostics({errors, degraded}) {
    const warnings = []
    if (errors) warnings.push('部分文档结构异常，结果可能不完整。')
    if (degraded) warnings.push('当前 SQLite 不支持三字索引，使用字面匹配。')
    return warnings.length ? {warnings, partial:true} : {}
  }

  function locate({ref, path}) {
    if (ref) check(ref.kind === 'wiki' && ref.vaultId === vaultId && ref.rev && ref.page,
      'stale_ref', '引用已失效，请重新查找')
    else pagePath(path)
    const match = index.lookup(ref ? {ref} : {path})
    const page = pages.get(match.path)
    check(page && (!ref || page.rev === ref.rev), 'stale_ref', '页面已变更，请重新查找')
    const file = files.readFile(page.path)
    check(file.rev === page.rev, 'stale_ref', '页面已变更，请重新查找')
    return { match, page }
  }

  function read({ref, path, cursor, full = false} = {}) {
    const health = diagnostics(sync())
    const {match, page} = locate({ref,path})
    const section = ref?.anchor && match.sections.find(s => sameAnchor(s.ref?.anchor, ref.anchor))
    check(!ref?.anchor || section, 'stale_ref', '段落已变化，请重新定位')
    const raw = section && !full ? page.text.slice(section.start, section.end) : page.text
    const version = hash(JSON.stringify([key, epoch, page.path, page.rev, section?.start ?? null]))
    let from = 0
    if (cursor != null) {
      const [tag, at] = String(cursor).split('.')
      from = Number(at)
      check(!full && tag === version && Number.isSafeInteger(from) && from > 0 && from < raw.length &&
        !/[\uDC00-\uDFFF]/.test(raw[from]), 'stale_ref', '分页已过期，请重新打开页面')
    }
    let end = full ? raw.length : Math.min(raw.length, from + PAGE_SIZE)
    if (end < raw.length && /[\uDC00-\uDFFF]/.test(raw[end])) end--
    ready()
    return {
      ...match, ...health, ref: section ? section.ref : match.ref, text: raw.slice(from, end),
      next: end < raw.length ? version + '.' + end : null,
      sections: match.sections.map(({ref, title, lines}) => ({ref, title, lines})),
    }
  }

  function afterWrite({afterHash, ...result}) {
    try {
      sync()
      // Replaying an operation returns its own receipt, never a reference to
      // a different revision an editor may have put at the same path since.
      if (result.removed) return pages.has(result.path) ? {...result, versionChanged:true} : result
      if (pages.get(result.path)?.rev !== afterHash) return {...result, versionChanged:true}
      const {ref} = index.lookup({path:result.path})
      return {...result, ref}
    } catch {
      // A committed file must never be appended twice because indexing failed.
      return {...result, indexPending:true}
    }
  }

  function validatePage(path, text) {
    validateText(text)
    const parsed = parsePage(path, text)
    check(!parsed.unsafe, 'invalid_markdown', '文档结构不完整，请检查标题、标识和代码块')
    check(!parsed.id || ![...pages.values()].some(p => p.path !== path && p.parsed.id === parsed.id),
      'ambiguous', '同一文档库已有此页面 ID')
  }

  function write(kind, args) {
    writing()
    const { operationId = randomUUID(), reason = '', source = '', ref } = args
    const actor = args.actor === 'agent' ? 'agent' : 'human'
    const requestHash = hash(JSON.stringify([kind,actor,ref,args.path,args.title,args.body,args.op,args.text,reason,source]))
    const old = journal.receipt({operationId,requestHash})
    if (old) return afterWrite(old)
    sync()
    let path, before = null, after
    if (kind === 'create') {
      path = pagePath(args.path)
      check(!pages.has(path), 'exists', '目标文件已存在')
      after = newText(args)
    } else {
      check(ref?.rev, 'conflict', '需要读取时的页面版本')
      const {page,match} = locate({ref})
      check(!match.unsafe && !page.parsed.unsafe, 'ambiguous', '文档结构或标识有歧义，请先在外部修复')
      path = page.path
      before = page.text
      if (kind === 'save') {
        check(!ref.anchor && actor === 'human', 'invalid_anchor', '完整保存需要整页地址')
        after = args.text
      } else after = editSection(page, args)
    }
    validatePage(path, after)
    writing()
    if (kind === 'create') {
      check(!fs.existsSync(files.resolveFile(path, true)), 'exists', '目标文件已存在')
    }
    const result = journal.commit({path,before,after,actor,reason,source,kind,operationId,requestHash})
    return afterWrite(result)
  }

  return Object.freeze({
    binding: scope, vaultId, writable: canWrite,
    boundTo(other) {
      check(!closed && guard() !== false)
      return other?.subject === scope.subject && other?.workspace === scope.workspace
    },
    status: () => sync(), sync, close, read,
    list() { return {...diagnostics(sync()), ...index.list()} },
    search(args) { return {...diagnostics(sync()), ...index.search(args)} },
    create: args => write('create', args),
    save: args => write('save', args),
    update: args => write('update', args),
    history(args = {}) { writing(); return journal.history(args) },
    diff(args) { writing(); return journal.diff(args) },
    revert(args) { writing(); return afterWrite(journal.revert(args)) },
  })
}
