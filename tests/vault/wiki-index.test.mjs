import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parsePage } from '../../src/vault/wiki/parse.mjs'
import { openIndex } from '../../src/vault/wiki/store.mjs'

const page = (path, text) => ({
  path, text, rev: createHash('sha256').update(text).digest('hex'), parsed: parsePage(path, text),
})
function open(t, file = ':memory:') {
  const store = openIndex({ file, vaultId: 'notes' })
  t.after(() => store.close())
  return store
}

test('positions preserve BOM, YAML, CRLF, surrogate pairs, setext and duplicate headings', () => {
  const text = ['\uFEFF---', 'id: 0006', 'aliases: [图, Notes]', 'tags: [计划]', 'custom: {yes: 1}',
    '---', '开场 😀', '', 'Project 🦋', '===', '正文', '### A', '1', '### A', '2', '#### Child', '3'].join('\r\n')
  const { parsed } = page('one.md', text)
  assert.equal(parsed.id, '0006')
  assert.deepEqual(parsed.aliases, ['图', 'Notes'])
  assert.deepEqual(parsed.tags, ['计划'])
  assert.equal(parsed.title, 'Project 🦋')
  const [intro, root, first, second, child] = parsed.sections
  assert.equal(intro.anchor, undefined)
  assert.equal(text.slice(intro.start, intro.end), '开场 😀\r\n\r\n')
  assert.equal(text.slice(root.bodyStart, root.bodyEnd), '正文\r\n')
  assert.deepEqual(first.anchor, { headings: ['Project 🦋', 'A'], occurrence: 1 })
  assert.deepEqual(second.anchor, { headings: ['Project 🦋', 'A'], occurrence: 2 })
  assert.deepEqual(second.lines, [14, 15])
  assert.equal(text.slice(second.bodyStart, second.bodyEnd), '2\r\n')
  assert.equal(text.slice(child.start, child.end), '#### Child\r\n3')
  assert.equal(second.startByte, Buffer.byteLength(text.slice(0, second.start)))
  assert.equal(second.endByte, Buffer.byteLength(text.slice(0, second.end)))
  assert.equal(parsed.unsafe, false)
})

test('parsing keeps code, escaped syntax, comments and external URLs out of the link graph', () => {
  const text = ['~~~md', '## fake', '[[ignored]]', '~~~', '', '    [[ignored]]', '',
    '\x60[[ignored]]\x60 <!-- [[ignored]] --> \\[[ignored]] [Remote](https://example.com/a.md)',
    '![[Here]] [[Here#State|状态]] [去读](../A%20B.md#C)'].join('\n')
  const { parsed } = page('b.md', text)
  assert.equal(parsed.sections.length, 1)
  assert.deepEqual(parsed.links.map(l => l.label), ['Here', '状态', '去读'])
  assert.equal(parsed.unsafe, false)
  for (const source of ['---\nid: [broken\n---', '---\nid: a\nid: b\n---',
    '---\nid: &one hi\naliases: [*one]\n---', '---\nid: !!js/function "anything"\n---']) {
    assert.throws(() => parsePage('bad.md', source), { code: 'invalid_markdown', message: 'invalid_markdown' })
  }
  for (const source of ['> # Heading', '~~~\nunclosed', '<!-- unclosed', '---\nid: ../bad\n---', 'A ^q\n\nB ^q']) {
    assert.equal(parsePage('unsafe.md', source).unsafe, true)
  }
})

test('resolve relative links, aliases, same-page and block anchors, ambiguity and backlinks', t => {
  const s = open(t)
  const source = page('dir/S.md', '# Intro\n[[entry]] [[dir/entry#B]] [[Alias#^ok|指向块]] ' +
    '[[#Intro]] [[Alias#Lost]] [[Alias#Repeat]] [[no-file]] [a](../A%20B.md#two-words) [local](entry.md)')
  const article = page('A B.md', '---\naliases: [Alias]\n---\n# Two Words\n内容 ^ok\n## Repeat\n## Repeat')
  const pages = [source, article, page('dir/entry.md', '# B'), page('other/entry.md', '# B')]
  s.sync(pages)
  const { links } = s.lookup({ path: source.path })
  assert.deepEqual(links.map(l => l.status), ['ambiguous', 'resolved', 'resolved', 'resolved',
    'missing_anchor', 'ambiguous_anchor', 'missing', 'resolved', 'resolved'])
  assert.equal(links[1].ref.page, 'path/dir/entry.md')
  assert.deepEqual(links[2].ref.anchor, { block: 'ok' })
  assert.deepEqual(s.lookup({ ref: links[2].ref }).ref, links[2].ref)
  assert.deepEqual(links[3].ref.anchor, { headings: ['Intro'], occurrence: 1 })
  assert.equal(links[7].ref.page, 'path/A B.md')
  assert.equal(links[8].ref.page, 'path/dir/entry.md')
  assert.deepEqual(s.lookup({ path: article.path }).backlinks, [{ label: 'Intro', ref: links[3].ref }])
  s.sync([source, article, pages[2]])
  assert.equal(s.lookup({ path: source.path }).links[0].status, 'resolved')
  s.sync([source, page('x.md', '# X\nfirst ^ok\n\nsecond ^ok'), page('ref.md', '[[x#^ok]]')])
  assert.equal(s.lookup({ path: 'ref.md' }).links[0].status, 'ambiguous_anchor')
  assert.ok(!s.lookup({ path: 'x.md' }).sections.some(r => r.anchor?.block))
})

test('an explicit address opens the target section and never a document quoting the link', t => {
  const index = open(t)
  const note = page('project/MEMTLE.md', '# MEMTLE\n## State\nCurrent')
  const quotes = page('other.md', '[[MEMTLE#State]]')
  const query = '[[MEMTLE#State]]'
  index.sync([note, quotes])
  const [hit] = index.search({ query }).hits
  assert.equal(hit.path, note.path)
  assert.equal(hit.excerpt, '## State\nCurrent')
  hit.ref.anchor.headings.length = 0
  assert.deepEqual(index.search({ query }).hits[0].ref.anchor.headings, ['MEMTLE','State'])
  index.sync([note, quotes, page('copy/MEMTLE.md', note.text)])
  assert.deepEqual(index.search({ query }).hits, [])
  index.sync([quotes, page(note.path, '# MEMTLE\n## New')])
  assert.deepEqual(index.search({ query }).hits, [])
})

test('a unique ID follows a move, path-only refs expire and duplicate IDs fail closed', t => {
  const s = open(t)
  const a = page('A.md', '---\nid: stable\n---\n# 页\n## 章节\n短')
  const b = page('B.md', '[[A]]')
  Object.freeze(a.parsed.sections[1])
  s.sync([a, b])
  const ref = s.lookup({ path: a.path }).sections[1].ref
  const old = s.lookup({ path: b.path }).ref
  const moved = page('M.md', a.text)
  s.sync([moved, page('N.md', b.text)])
  assert.equal(s.lookup({ ref }).path, moved.path)
  assert.throws(() => s.lookup({ ref: old }), { code: 'stale_ref' })
  assert.throws(() => s.lookup({ ref: { ...ref, vaultId: 'other' } }), { code: 'forbidden' })
  assert.throws(() => s.lookup({ ref: { ...ref, anchor: { ...ref.anchor, occurrence: 999 } } }), { code: 'stale_ref' })
  assert.equal(s.sync([a, moved]).errors, 2)
  assert.throws(() => s.lookup({ ref }), { code: 'ambiguous' })
  assert.equal(s.lookup({ path: moved.path }).unsafe, true)
  assert.equal(s.lookup({ path: a.path }).ref.page, 'path/A.md')
  s.sync([moved])
  assert.equal(s.lookup({ path: moved.path }).unsafe, false)
  assert.equal(s.lookup({ ref }).ref.page, 'id/stable')
  s.sync([page(moved.path, moved.text + ' changed')])
  assert.throws(() => s.lookup({ ref }), { code: 'stale_ref' })
  assert.equal(s.search({query:'changed'}).hits.length, 1)
  s.sync([])
  assert.deepEqual(s.search({query:'changed'}), { hits: [] })
})

test('search covers short text, mixed CJK, aliases, trigram and literal fallback with stable rebuilds', t => {
  const file = join(mkdtempSync(join(tmpdir(), 'memtle-index-')), 'test.sqlite')
  const docs = [
    page('A.md', '---\nid: a\naliases: [Atlas]\n---\n# 标题\n## 长节\n' +
      '🤝'.repeat(801) + 'Anthropic记忆宫殿\n## 短\n短语 ^short'),
    page('B.md', '# Other\n只提到 Atlas 和 Anthropic。[[A#短]]'),
    page('C.md', '开场\n\n# 尾\n终。👋'),
  ]
  const s = open(t, file)
  assert.throws(() => s.list(), {code:'unavailable'})
  s.sync(docs)
  assert.equal(s.search({ query: 'Atlas' }).hits[0].path, 'A.md')
  assert.equal(s.search({ query: 'Atlas' }).hits[0].ref.anchor.block, undefined)
  assert.equal(s.search({ query: '短语' }).hits[0].ref.anchor.block, 'short')
  assert.equal(s.search({ query: '开场' }).hits[0].path, 'C.md')
  assert.equal(s.search({ query: '👋' }).hits[0].path, 'C.md')
  assert.equal(s.search({ query: '记忆宫殿' }).hits[0].path, 'A.md')
  assert.equal(s.search({ query: 'anthropic' }).hits.length, 2)
  const query = { query: 'Anthropic 记忆', limit: 1 }
  const result = s.search(query)
  assert.equal(result.hits.length, 1)
  const [hit] = result.hits
  assert.equal(hit.path, 'A.md')
  assert.deepEqual(hit.ref.anchor.headings, ['标题', '长节'])
  assert.ok(hit.excerpt.includes('Anthropic记忆'))
  assert.ok(hit.excerpt.isWellFormed())
  assert.ok([...hit.excerpt].length <= 240)
  const doc = s.lookup({ ref: hit.ref })
  s.sync(docs.toReversed(), { full: true })
  assert.deepEqual(s.lookup({ ref: hit.ref }), doc)
  assert.deepEqual(s.search(query), result)
  s.close()
  assert.throws(() => s.list(), {code:'unavailable'})
  assert.throws(() => openIndex({ file, vaultId: 'wrong' }), {code:'forbidden'})
  for (const index of [open(t, file), open(t)]) {
    index.sync(docs)
    assert.deepEqual(index.search(query), result)
    assert.deepEqual(index.lookup({ ref: hit.ref }), doc)
  }
})

test('a generic short page heading cannot outrank a paragraph matching more of the question', t => {
  const index = open(t)
  index.sync([page('PF-41.md', '# 试点\n\n## 项目记录\n\nPF-41 的试点范围定为一楼。\n')])
  const [hit] = index.search({ query: 'PF-41 现在的试点范围是哪里？' }).hits
  assert.deepEqual(hit.ref.anchor.headings, ['试点', '项目记录'])
  assert.match(hit.excerpt, /一楼/)
})

test('a failed transaction never exposes stale search results, corruption is sanitized', t => {
  const s = open(t)
  const original = page('A.md', 'early')
  s.sync([original])
  assert.throws(() => s.sync([{ ...page('B.md', 'broken'), text: null }]), { code: 'unavailable' })
  assert.throws(() => s.search({ query: 'early' }), { code: 'unavailable' })
  s.sync([original])
  assert.equal(s.search({ query: 'early' }).hits.length, 1)
  const file = join(mkdtempSync(join(tmpdir(), 'memtle-index-')), 'bad.sqlite')
  writeFileSync(file, 'not a database')
  assert.throws(() => openIndex({ file, vaultId: 'notes' }), { code: 'unavailable', message: 'unavailable' })
})
