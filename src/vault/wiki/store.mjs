import { posix } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import Database from '../database.mjs'
import { planQueryTerms, ftsOrExpression } from '../recall/terms.mjs'
import { bigrams, queryCoverage } from '../recall/score.mjs'

const schema = 1
const fail = code => { throw Object.assign(new Error(code), { code }) }
const fold = value => value.normalize('NFC').toLowerCase()
const stem = name => name.replace(/\.md$/i, '')
const refFor = (vaultId, { page, rev }, anchor) =>
  ({ kind: 'wiki', vaultId, page, rev, ...(anchor && { anchor }) })

function initialize(db, vaultId) {
  db.exec('CREATE TABLE IF NOT EXISTS meta(vault TEXT PRIMARY KEY, version INTEGER NOT NULL)')
  const binding = db.prepare('SELECT * FROM meta').get()
  if (binding && binding.vault !== vaultId) fail('forbidden')
  if (binding && binding.version !== schema) fail('unavailable')
  if (!binding) db.prepare('INSERT INTO meta VALUES (?, ?)').run(vaultId, schema)
  db.exec('CREATE TABLE IF NOT EXISTS pages(path TEXT PRIMARY KEY, page TEXT NOT NULL, rev TEXT NOT NULL, ' +
    'id TEXT, title TEXT NOT NULL, aliases TEXT, tags TEXT, unsafe INTEGER);' +
    'CREATE INDEX IF NOT EXISTS page_id ON pages(id);' +
    'CREATE INDEX IF NOT EXISTS page_ref ON pages(page);' +
    'CREATE TABLE IF NOT EXISTS sections(id INTEGER PRIMARY KEY, path TEXT NOT NULL, ord INTEGER NOT NULL, ' +
    'location TEXT NOT NULL, body TEXT NOT NULL, searchable TEXT NOT NULL, UNIQUE(path,ord));' +
    'CREATE TABLE IF NOT EXISTS links(src TEXT NOT NULL, dst TEXT, target TEXT, label TEXT, status TEXT, ' +
    'srcAnchor TEXT, dstAnchor TEXT);' +
    'CREATE INDEX IF NOT EXISTS outgoing ON links(src);' +
    'CREATE INDEX IF NOT EXISTS incoming ON links(dst);' +
    'CREATE VIRTUAL TABLE IF NOT EXISTS sections_fts USING fts5(value, tokenize="unicode61")')
  try {
    db.exec('CREATE VIRTUAL TABLE IF NOT EXISTS sections_tri USING fts5(value, tokenize="trigram")')
    return true
  } catch (error) {
    if (!/no such tokenizer: trigram/i.test(error.message)) throw error
    return false
  }
}

// A bare name can refer to several files or aliases. Build the map from the
// complete, already-filtered scan, so a rename or collision also repairs inlinks.
function catalog(pages) {
  const byPath = new Map(), names = new Map(), ids = new Set(), duplicates = new Set()
  for (const item of pages) {
    const { path, parsed: { id, aliases } } = item
    if (byPath.has(path)) fail('ambiguous')
    byPath.set(path, item)
    if (id && ids.has(id)) duplicates.add(id)
    if (id) ids.add(id)
    for (const name of [stem(posix.basename(path)), ...aliases]) {
      const key = fold(name)
      if (!names.has(key)) names.set(key, new Set())
      names.get(key).add(item)
    }
  }
  return { byPath, names, duplicates }
}

function resolveLink(catalog, src, { target, wiki }) {
  let [name, ...parts] = target.split('#')
  try {
    name = decodeURIComponent(name).trim()
    parts = parts.map(s => decodeURIComponent(s).trim())
  } catch { return { status: 'missing' } }
  if (/^(?:\/|[a-z][\w+.-]*:)|[\\\x00-\x1f]/i.test(name)) return { status: 'missing' }
  let item
  if (!name) item = catalog.byPath.get(src)
  else if (wiki && !name.includes('/')) {
    const candidates = catalog.names.get(fold(stem(name)))
    if (candidates?.size > 1) return { status: 'ambiguous' }
    item = candidates?.values().next().value
  } else {
    const base = !wiki || /^\.\.?\//.test(name) ? posix.dirname(src) : ''
    const path = posix.join(base, name)
    item = catalog.byPath.get(/\.md$/i.test(path) ? path : path + '.md')
  }
  if (!item) return { status: 'missing' }
  if (!parts.length) return { status: 'resolved', dst: item.path }
  const fragment = parts.join('#')
  const matches = item.parsed.sections.filter(({ anchor }) => {
    if (fragment.startsWith('^')) return anchor?.block === fragment.slice(1)
    if (!anchor?.headings) return false
    const suffix = fold(anchor.headings.slice(-parts.length).join('#'))
    return suffix === fold(fragment) || (!wiki && suffix.replace(/\s+/g, '-') === fold(fragment))
  })
  if (matches.length !== 1) return { status: matches.length ? 'ambiguous_anchor' : 'missing_anchor' }
  return { status: 'resolved', dst: item.path, anchor: matches[0].anchor }
}

function relink(db, pages, index) {
  db.exec('DELETE FROM links')
  const insert = db.prepare('INSERT INTO links VALUES (?, ?, ?, ?, ?, ?, ?)')
  for (const item of pages) {
    for (const link of item.parsed.links) {
      const { status, dst, anchor } = resolveLink(index, item.path, link)
      insert.run(item.path, dst ?? null, link.target, link.label, status,
        JSON.stringify(link.source ?? null), JSON.stringify(anchor ?? null))
    }
  }
}

function separateScripts(text) {
  // unicode61 can group a recent emoji or adjacent Han run with a Latin word.
  return text.replace(/[^\p{L}\p{N}\p{M}_-]+/gu, ' ').replace(/(\p{Script=Han}+)/gu, ' $1 ')
}

function indexSections(db, item, trigram) {
  const { path, text, parsed } = item
  const insert = db.prepare('INSERT INTO sections(path, ord, location, body, searchable) VALUES (?, ?, ?, ?, ?)')
  const words = db.prepare('INSERT INTO sections_fts(rowid,value) VALUES (?,?)')
  const tri = trigram && db.prepare('INSERT INTO sections_tri(rowid,value) VALUES (?,?)')
  const names = [parsed.title, ...parsed.aliases, ...parsed.tags, stem(posix.basename(path))].join('\n')
  const seen = new Set(), repeated = new Set()
  for (const { anchor } of parsed.sections) {
    if (!anchor?.block) continue
    if (seen.has(anchor.block)) repeated.add(anchor.block)
    seen.add(anchor.block)
  }
  for (const [ord, section] of parsed.sections.entries()) {
    if (repeated.has(section.anchor?.block)) continue
    const body = text.slice(section.start, section.end)
    // Page names and aliases belong only to the entry section.
    const searchable = [ord === 0 ? names : '', section.title, body].join('\n')
    const { lastInsertRowid } = insert.run(path, ord, JSON.stringify(section), body, searchable)
    words.run(lastInsertRowid, separateScripts(searchable))
    if (tri) tri.run(lastInsertRowid, searchable)
  }
}

function synchronize(db, trigram, index, pages, full) {
  const previous = new Map(db.prepare('SELECT path, rev, page FROM pages').all().map(p => [p.path, p]))
  const changed = pages.filter(({ path, rev }) => full || previous.get(path)?.rev !== rev)
  const removed = [...previous.keys()].filter(path => !index.byPath.has(path))
  if (changed.length || removed.length) {
    const erase = ['DELETE FROM sections_fts WHERE rowid IN (SELECT id FROM sections WHERE path=?)',
      ...(trigram ? ['DELETE FROM sections_tri WHERE rowid IN (SELECT id FROM sections WHERE path=?)'] : []),
      'DELETE FROM sections WHERE path=?', 'DELETE FROM pages WHERE path=?'].map(sql => db.prepare(sql))
    for (const path of removed.concat(changed.map(p => p.path))) {
      if (previous.has(path)) for (const stmt of erase) stmt.run(path)
    }
    // Even untouched pages can switch between path and ID when a duplicate appears.
    const put = db.prepare('INSERT OR REPLACE INTO pages VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    for (const { path, rev, parsed } of pages) {
      const { id, title, aliases, tags, unsafe } = parsed
      const duplicate = index.duplicates.has(id)
      const page = id && !duplicate ? 'id/' + id : 'path/' + path
      const old = previous.get(path)
      if (!full && old?.rev === rev && old.page === page) continue
      put.run(path, page, rev, id ?? null, title, JSON.stringify(aliases), JSON.stringify(tags), Number(unsafe || duplicate))
    }
    for (const item of changed) indexSections(db, item, trigram)
    relink(db, pages, index)
  }
  const errors = pages.filter(p => p.parsed.unsafe || index.duplicates.has(p.parsed.id)).length
  return { pages: pages.length, errors, ...(!trigram && { degraded: true }) }
}

function outgoing(db, vaultId, path) {
  const rows = db.prepare('SELECT l.label, l.status, l.dstAnchor, p.page, p.rev FROM links l ' +
    'LEFT JOIN pages p ON p.path=l.dst WHERE l.src=? ORDER BY l.rowid').all(path)
  return rows.map(row => ({ label: row.label, status: row.status,
    ...(row.page && { ref: refFor(vaultId, row, JSON.parse(row.dstAnchor)) }) }))
}

function incoming(db, vaultId, path) {
  const rows = db.prepare('SELECT DISTINCT p.title,p.page,p.rev,l.srcAnchor,p.path FROM links l ' +
    'JOIN pages p ON p.path=l.src WHERE l.dst=? ORDER BY p.path,l.srcAnchor').all(path)
  return rows.map(row => ({ label: row.title, ref: refFor(vaultId, row, JSON.parse(row.srcAnchor)) }))
}

function lookup(db, vaultId, { ref, path }) {
  let row
  if (ref !== undefined) {
    if (path !== undefined || ref?.kind !== 'wiki' || typeof ref.page !== 'string') fail('stale_ref')
    if (ref.vaultId !== vaultId) fail('forbidden')
    row = db.prepare('SELECT * FROM pages WHERE page=?').get(ref.page)
    if (!row && ref.page.startsWith('id/') && db.prepare('SELECT 1 FROM pages WHERE id=?').get(ref.page.slice(3))) {
      fail('ambiguous')
    }
    if (!row || ref.rev !== row.rev) fail('stale_ref')
  } else {
    if (typeof path !== 'string') fail('not_found')
    row = db.prepare('SELECT * FROM pages WHERE path=?').get(path)
    if (!row) fail('not_found')
  }
  const sections = db.prepare('SELECT location FROM sections WHERE path=? ORDER BY ord').all(row.path)
    .map(({ location }) => {
      const section = JSON.parse(location)
      return { ...section, ref: refFor(vaultId, row, section.anchor) }
    })
  const selected = ref?.anchor === undefined ? null : sections.find(s => isDeepStrictEqual(s.anchor, ref.anchor))
  if (ref?.anchor !== undefined && !selected) fail('stale_ref')
  return { ref: selected?.ref ?? refFor(vaultId, row), path: row.path, title: row.title, unsafe: !!row.unsafe,
    sections, links: outgoing(db, vaultId, row.path), backlinks: incoming(db, vaultId, row.path) }
}

// Prefer the paragraph around a literal match, even near the end of a long section.
function excerpt(body, terms) {
  const text = body.trim()
  const lower = text.toLowerCase()
  let at = 0
  for (const term of terms) {
    const index = lower.indexOf(term.toLowerCase())
    if (index >= 0) { at = index; break }
  }
  const paragraph = text.lastIndexOf('\n\n', at)
  let left = Math.max(at - 64, paragraph < 0 ? 0 : paragraph + 2)
  if (/[\uDC00-\uDFFF]/.test(text[left])) left--
  return [...text.slice(left, left + 480)].slice(0, 240).join('')
}

// An explicit address must open its target, even if another page quotes it verbatim.
function addressHit(db, vaultId, index, target) {
  const { dst, anchor } = resolveLink(index, '', { target, wiki: true })
  if (!dst) return { hits: [] }
  const row = db.prepare('SELECT page,rev,title FROM pages WHERE path=?').get(dst)
  const { text, parsed } = index.byPath.get(dst)
  const section = anchor ? parsed.sections.find(s => s.anchor === anchor) : parsed.sections[0]
  return { hits: [{ ref: refFor(vaultId, row, structuredClone(anchor)), path: dst, title: row.title,
    excerpt: excerpt(text.slice(section.start, section.end), []), lines: [...section.lines] }] }
}

function search(db, vaultId, trigram, index, { query, limit = 8 }) {
  if (typeof query !== 'string' || !query.trim()) return { hits: [] }
  const text = query.trim()
  const address = /^!?\[\[([^\[\]\n|]+)(?:\|[^\[\]\n]*)?\]\]$/.exec(text)
  if (address) return addressHit(db, vaultId, index, address[1])
  const { latin, cjkWindows, cjkShort } = planQueryTerms(separateScripts(text))
  const routes = [], args = []
  function match(table, terms) {
    if (!terms.length) return
    routes.push('SELECT rowid FROM ' + table + ' WHERE ' + table + ' MATCH ?')
    args.push(ftsOrExpression(terms))
  }
  match('sections_fts', latin.filter(term => /[\p{L}\p{N}]/u.test(term)))
  if (trigram) match('sections_tri', cjkWindows)
  const literals = trigram ? cjkShort : [...cjkShort, ...cjkWindows]
  if (!routes.length && !literals.length) literals.push(text)
  for (const term of literals) {
    routes.push('SELECT id FROM sections WHERE instr(lower(searchable),lower(?))>0')
    args.push(term)
  }
  const rows = db.prepare('SELECT p.path,p.title,p.aliases,p.page,p.rev,s.ord,s.location,s.body FROM sections s ' +
    'JOIN pages p ON p.path=s.path WHERE s.id IN (' + routes.join(' UNION ') + ') ORDER BY p.path,s.ord').all(...args)
  const best = new Map()
  const needle = fold(text)
  const terms = [text, ...latin, ...cjkShort, ...cjkWindows]
  const querySize = bigrams(text).size
  for (const row of rows) {
    const { anchor, title, lines } = JSON.parse(row.location)
    const exact = [row.title, ...JSON.parse(row.aliases), stem(posix.basename(row.path))].some(n => fold(n) === needle)
    const sample = excerpt(row.body, terms)
    // A two-character heading can have 100% coverage with a single bigram.
    // Prefer more shared query bigrams, using coverage to break ties.
    const { shared, coverage } = queryCoverage(text, sample)
    const score = (exact ? 8 : 0) + (fold(title) === needle ? 4 : 0) +
      (fold(sample).includes(needle) ? 2 : 0) + (shared + coverage) / (querySize + 1)
    const prev = best.get(row.path)
    if (prev && (prev.score > score || (prev.score === score && !anchor?.block))) continue
    best.set(row.path, { score, hit: { ref: refFor(vaultId, row, anchor), title: row.title, path: row.path,
      excerpt: sample, lines } })
  }
  const size = Number.isInteger(limit) ? Math.max(1, Math.min(limit, 50)) : 8
  const hits = [...best.values()].sort((a, b) => b.score - a.score).slice(0, size).map(x => x.hit)
  return { hits, ...(!trigram && { degraded: true }) }
}

export function openIndex({ file, vaultId }) {
  let db, trigram
  try {
    db = new Database(file)
    trigram = db.transaction(() => initialize(db, vaultId))()
  } catch (error) {
    db?.close()
    if (error.code === 'forbidden') throw error
    if (/^SQLITE_(NOTADB|CORRUPT)(?:_|$)/.test(error.code) || (error.code === "ERR_SQLITE_ERROR" && [11,26].includes(error.errcode & 255)))
      throw Object.assign(new Error('unavailable'), {code:'unavailable', corrupt:true})
    fail('unavailable')
  }
  // A persisted snapshot is never authoritative until the controller reconciles
  // it with a complete scan. A failed transaction leaves the prior index intact.
  let snapshot
  const sync = db.transaction((index, pages, full) => synchronize(db, trigram, index, pages, full))
  function checked(fn) {
    return args => {
      if (!snapshot || !db.open) fail('unavailable')
      try { return fn(args ?? {}) }
      catch (error) {
        if (['forbidden', 'ambiguous', 'not_found', 'stale_ref'].includes(error.code)) throw error
        fail('unavailable')
      }
    }
  }
  return {
    sync(pages, { full = false } = {}) {
      snapshot = undefined
      try {
        const index = catalog(pages)
        const result = sync(index, pages, full)
        snapshot = index
        return result
      } catch { fail('unavailable') }
    },
    list: checked(() => ({
      pages: db.prepare('SELECT path,title,page,rev FROM pages ORDER BY path').all()
        .map(row => ({ path: row.path, title: row.title, ref: refFor(vaultId, row) })),
    })),
    search: checked(args => search(db, vaultId, trigram, snapshot, args)),
    lookup: checked(args => lookup(db, vaultId, args)),
    close() {
      snapshot = undefined
      if (db.open) db.close()
    },
  }
}
