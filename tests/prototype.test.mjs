import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempDisposableSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../src/server.mjs'
import { openLibrary } from '../src/library.mjs'
import { clip } from '../vendor/weknora/render.ts'

async function listen(t, server) {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => new Promise((r) => server.close(r)))
  return 'http://127.0.0.1:' + server.address().port
}

test('one hop is distinct from direct evidence and does not recurse', (t) => {
  const lib = openLibrary(':memory:')
  t.after(lib.close)
  const hits = lib.search('订单退款')
  assert.equal(hits[0].id, 'orders')
  assert.equal(hits.find((p) => p.id === 'ADR17').from, 'orders')
  assert.ok(!hits.some((p) => p.id === 'audit'))
  assert.deepEqual(lib.read('ADR17').backlinks.sort(), ['ledger', 'orders'])
  assert.equal(lib.search('RefundService')[0].id, 'payments')
  assert.equal(clip('a😀b', 2).text.isWellFormed(), true)
})

test('draft checks and a stale write never change stored content', () => {
  const tmp = mkdtempDisposableSync(join(tmpdir(), 'world-tree-'))
  const path = join(tmp.path, 'data.sqlite')
  let lib = openLibrary(path)
  try {
    const input = { id: 'demo', version: 0, body: '# 订单退款\n[[orders]] 和 `[[忽略]]`' }
    const plan = lib.save(input, true)
    assert.deepEqual(plan.links, ['orders'])
    assert.ok(plan.similar.some((p) => p.strong))
    assert.throws(() => lib.read('demo'), { status: 404 })
    lib.save(input)
    assert.throws(() => lib.save(input), { status: 409 })
    lib.save({ ...input, version: 1, body: '# 改动' })
    lib.close()
    lib = openLibrary(path)
    assert.equal(lib.read('demo').version, 2)
    lib.save({ ...input, version: 2, body: lib.read('demo', 1).body })
    assert.equal(lib.read('demo').version, 3)
    assert.equal(lib.read('demo').body, input.body)
  } finally {
    lib.close()
    tmp.remove()
  }
})

test('browser API refuses cross-origin writes and renders untrusted HTML as text', async (t) => {
  const api = (await listen(t, createApp(':memory:'))) + '/api/v1/'
  const post = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'unsafe', body: '# Demo\n<script>alert(1)</script>', version: 0 }),
  }
  assert.equal(
    (await fetch(api + 'pages', { ...post, headers: { ...post.headers, origin: 'https://example.org' } }))
      .status,
    403,
  )
  assert.equal((await fetch(api + 'preview', post)).status, 200)
  assert.equal((await fetch(api + 'pages', post)).status, 200)
  assert.equal((await fetch(api + 'pages', post)).status, 409)
  const p = await (await fetch(api + 'page?id=unsafe')).json()
  assert.ok(!p.html.includes('<script>'))
  assert.equal((await fetch(api + 'pages?source=weknora')).status, 503)
})

test('WeKnora client scopes search, handles raw Wiki responses, and keeps credentials off the UI', async (t) => {
  let query
  const base = await listen(
    t,
    createServer(async (req, res) => {
      assert.equal(req.headers['x-api-key'], 'test-only')
      const path = new URL(req.url, 'http://localhost').pathname
      const p = { slug: 'policy/a', title: 'A', knowledge_base_id: 'demo', content: 'hello', version: 1 }
      if (path === '/api/v1/knowledge-search') {
        let raw = ''
        for await (const part of req) raw += part
        query = JSON.parse(raw)
        return res.end(JSON.stringify({ data: [{ knowledge_id: 'a', content: 'found' }] }))
      }
      if (path === '/api/v1/knowledgebase/demo/wiki/pages') return res.end(JSON.stringify({ pages: [p] }))
      if (path.endsWith('/policy/a')) return res.end(JSON.stringify(p))
      res.writeHead(403)
      res.end('test-only')
    }),
  )
  const api =
    (await listen(
      t,
      createApp(':memory:', {
        WEKNORA_API_KEY: 'test-only',
        WEKNORA_BASE_URL: base + '/api/v1',
        WEKNORA_KB_ID: 'demo',
      }),
    )) + '/api/v1/'
  const get = (path) => fetch(api + path + '?source=weknora')
  assert.equal((await (await get('pages')).json()).pages[0].id, 'policy/a')
  assert.equal((await (await fetch(api + 'page?source=weknora&id=policy/a')).json()).body, 'hello')
  assert.equal((await (await fetch(api + 'evidence?source=weknora&q=abc')).json())[0].text, 'found')
  assert.deepEqual(query.knowledge_base_ids, ['demo'])
  assert.equal((await fetch(api + 'pages?source=weknora', { method: 'POST' })).status, 405)
  const error = await fetch(api + 'page?source=weknora&id=no')
  assert.equal(error.status, 403)
  assert.ok(!(await error.text()).includes('test-only'))
})
