import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../dist/web/spatial.js', import.meta.url), 'utf8')
const TreeSpace = runInNewContext(source + '\nTreeSpace')
test('spatial graph keeps the chosen page at origin, omits absent and self links and draws mutual links once', () => {
  const pages = [
    { id: 'a', edges: ['b', 'c', 'other'] },
    { id: 'b', edges: ['a', 'b'] },
    { id: 'c', edges: [] },
    { id: 'd', edges: [] },
  ]
  const { nodes, edges } = TreeSpace.layout(pages, 'b')
  assert.equal(nodes[0].p.id, 'b')
  assert.equal(Math.hypot(nodes[0].x, nodes[0].y, nodes[0].z), 0)
  assert.equal(edges.length, 2)
  assert.equal(nodes[1].degree, 2)
  assert.equal(nodes[3].degree, 0)
  assert.ok(nodes.some((n) => n.z !== 0))
  assert.equal(TreeSpace.layout(pages.slice(0, 1), 'missing').nodes[0].p.id, 'a')
})
test('view choice survives reload and unavailable storage falls back to spatial', () => {
  const data = new Map()
  const storage = { localStorage: { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) } }
  const load = () => runInNewContext(source + '\nTreeSpace', storage)
  load().remember(false)
  assert.equal(load().preferred(), false)
  TreeSpace.remember(false)
  assert.equal(TreeSpace.preferred(), true)
})
