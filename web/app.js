const $ = (id) => document.getElementById(id)
const button = (text, fn, cls = '') => {
  const b = document.createElement('button')
  b.textContent = text
  b.className = cls
  b.onclick = () => run(fn)
  return b
}
function el(tag, text) {
  const n = document.createElement(tag)
  n.textContent = text
  return n
}
let withKernel = false
let current,
  graph = [],
  catalog = new Map(),
  mode = 'local',
  ticket = 0,
  editing,
  filter = 0
async function run(fn) {
  $('error').hidden = true
  try {
    await fn()
  } catch (e) {
    $('dialog').close()
    $('error').textContent = e.message
    $('error').hidden = false
  }
}
async function api(route, params = {}, data) {
  const url = '/api/v1/' + route + '?' + new URLSearchParams({ ...params, source: mode })
  const res = await fetch(
    url,
    data
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
      : {},
  )
  const body = await res.json()
  if (!res.ok) throw Error(body.error)
  return body
}
function name(id) {
  return catalog.get(id)?.title || id
}
function go(id) {
  $('dialog').close()
  return openPage(id)
}
function links(label, ids) {
  const section = el('section', '')
  section.append(el('small', label + ' · ' + ids.length))
  for (const id of ids) section.append(button(name(id), () => go(id), 'row'))
  if (!ids.length) section.append(el('span', '暂无关联'))
  $('relations').append(section)
}
function showDialog(title) {
  $('heading').textContent = title
  $('detail').replaceChildren()
  $('dialog').showModal()
}
function edit(id, body, version) {
  if (editing || mode !== 'local') return
  ticket++
  editing = { version }
  $('edit').hidden = false
  $('reader').hidden = true
  $('action').textContent = version ? '编辑页面' : '新建页面'
  $('slug').value = id
  $('slug').readOnly = version > 0
  $('body').value = body
  for (const key of ['new', 'import', 'source', 'graph']) $(key).disabled = true
  $(version ? 'body' : 'slug').focus()
}
function finish() {
  editing = null
  $('edit').hidden = true
  $('reader').hidden = false
  for (const key of ['new', 'import', 'source', 'graph']) $(key).disabled = false
}
function highlight() {
  for (const b of $('list').children) b.classList.toggle('active', b.dataset.id === current?.id)
}
async function openPage(id) {
  if (editing) throw Error('请先保存草稿或取消编辑')
  const t = ++ticket
  const page = await api('page', { id })
  if (t !== ticket) return
  current = page
  highlight()
  const bar = el('div', '')
  bar.className = 'bar'
  bar.append(el('small', id + '   /   v' + page.version))
  if (mode === 'local') bar.append(button('编辑页面', () => edit(id, page.body, page.version)))
  if (mode === 'local' && withKernel)
    bar.append(
      button('查看分块', async () => {
        const result = await api('passages', { id, version: page.version, q: $('search').value })
        if (current !== page || editing) return
        showDialog('原文分块 · ' + result.strategy)
        for (const [i, chunk] of result.passages.entries()) {
          $('detail').append(
            el('h3', '第 ' + (i + 1) + ' 段'),
            el(
              'small',
              id + ' · v' + result.version + ' · 字符区间 [' + chunk.start + ', ' + chunk.end + ')',
            ),
          )
          if (chunk.header) $('detail').append(el('p', chunk.header))
          if (chunk.snippet) $('detail').append(el('blockquote', chunk.snippet))
          $('detail').append(el('pre', chunk.text))
        }
      }),
    )
  const article = el('article', '')
  article.innerHTML = page.html
  for (const a of article.querySelectorAll('a')) {
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
  }
  if (!article.querySelector('h1')) article.prepend(el('h1', page.title))
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT)
  const texts = []
  while (walker.nextNode()) texts.push(walker.currentNode)
  for (const text of texts) {
    if (text.parentElement.closest('pre,code,a')) continue
    const pieces = text.data.split(/(\[\[[^\[\]\n]+\]\])/g)
    if (pieces.length > 1)
      text.replaceWith(
        ...pieces.map((x, i) => {
          if (i % 2 === 0) return x
          const [key, label] = x.slice(2, -2).split('|')
          const target = key.split('#')[0].trim().replace(/\.md$/i, '')
          const dest = page.edges.find((e) => e === target || name(e) === target)
          return dest ? button(label || target, () => go(dest), 'link') : x
        }),
      )
  }
  $('reader').replaceChildren(bar, article)
  $('relations').replaceChildren()
  links('关联页面', page.edges)
  links('反向引用', page.backlinks)
  if (page.related.length)
    links(
      '可能相关',
      page.related.map((p) => p.id),
    )
  if (page.missing.length) $('relations').append(el('p', '待补链接 · ' + page.missing.join('、')))
  if (page.sources?.length) $('relations').append(el('p', '来源 · ' + page.sources.join('、')))
  if (page.history.length) {
    const history = el('section', '')
    history.append(el('small', '版本历史'))
    for (const h of page.history)
      history.append(
        button(
          'v' + h.version + ' · ' + h.saved + ' UTC',
          async () => {
            if (editing) return
            const old = await api('page', { id, version: h.version })
            if (current !== page) return
            showDialog('版本 ' + h.version)
            $('detail').append(el('pre', old.body))
            if (h.version !== page.version)
              $('detail').append(
                button(
                  '恢复为新版本',
                  () => {
                    $('dialog').close()
                    return save({ id, body: old.body, version: page.version })
                  },
                  'primary',
                ),
              )
          },
          'row',
        ),
      )
    $('relations').append(history)
  }
}
async function refresh() {
  const seq = ++filter
  const q = $('search').value
  const data = await api('pages', { q })
  if (seq !== filter) return
  graph = data.graph
  $('count').textContent =
    (q ? '检索结果' : '知识目录') + ' · ' + data.pages.length + (mode === 'weknora' ? '（前 50 页）' : '')
  $('list').replaceChildren()
  for (const p of data.pages) {
    catalog.set(p.id, p)
    const b = button(p.title, () => go(p.id), 'row')
    b.dataset.id = p.id
    if (q) b.append(el('small', p.reason === 'neighbor' ? '经 ' + name(p.from) + ' 发现' : '直接命中'))
    $('list').append(b)
  }
  if (!data.pages.length) $('list').append(el('p', '没有匹配的页面'))
  highlight()
  return data.pages
}
async function save(data) {
  await api('pages', {}, data)
  finish()
  $('search').value = ''
  await refresh()
  await openPage(data.id)
}
$('check').onclick = () =>
  run(async () => {
    const plan = await api(
      'preview',
      {},
      { id: $('slug').value.trim(), body: $('body').value, version: editing.version },
    )
    showDialog('写入前检查')
    $('detail').append(
      el('h3', plan.title),
      ...(plan.quality
        ? [el('p', plan.quality.repeated ? '检测到大段重复，请核对正文。' : '未检测到大段重复。')]
        : []),
      el(
        'p',
        plan.conflict
          ? '同名或版本冲突，保存会被拒绝。'
          : plan.operation === 'update'
            ? '将生成新版本'
            : '将创建新页面',
      ),
      el('p', '引用目标 · ' + (plan.links.join('、') || '无')),
      el(
        'p',
        '相似页面 · ' +
          (plan.similar.map((p) => p.title + (p.strong ? '（同名）' : '')).join('、') || '无'),
      ),
    )
  })
$('edit').onsubmit = (e) => {
  e.preventDefault()
  run(() => save({ id: $('slug').value.trim(), body: $('body').value, version: editing.version }))
}
$('cancel').onclick = () => {
  finish()
  $('error').hidden = true
}
$('new').onclick = () => edit('', '# ', 0)
$('import').onclick = () => $('file').click()
$('file').onchange = () =>
  run(async () => {
    const f = $('file').files[0]
    $('file').value = ''
    if (!f) return
    if (f.size > 262144) throw Error('文件超过 256 KiB')
    edit(f.name.replace(/\.(md|markdown)$/i, ''), await f.text(), 0)
  })
$('close').onclick = () => $('dialog').close()
$('graph').onclick = () => {
  showDialog('当前结果 · 关系图谱（最多 40 页）')
  const svg = (tag, attrs) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v)
    return n
  }
  const canvas = svg('svg', { viewBox: '0 0 920 500' })
  for (const p of graph)
    for (const key of p.edges) {
      const other = graph.find((n) => n.id === key)
      if (other)
        canvas.append(svg('line', { x1: p.x, y1: p.y, x2: other.x, y2: other.y, stroke: '#96b8a8' }))
    }
  for (const n of graph) {
    const g = svg('g', { tabindex: 0, role: 'button' })
    const left = n.side === 'left'
    const label = svg('text', {
      x: n.x + (left ? -16 : 16),
      y: n.y + 5,
      'text-anchor': left ? 'end' : 'start',
    })
    label.textContent = n.label
    g.append(
      svg('circle', { cx: n.x, cy: n.y, r: 9, fill: n.id === current?.id ? '#cb772d' : '#20745d' }),
      label,
    )
    g.onclick = () => run(() => go(n.id))
    g.onkeydown = (e) => {
      if (e.key === 'Enter') g.onclick()
    }
    canvas.append(g)
  }
  $('detail').append(graph.length ? canvas : el('p', '没有可展示的页面'))
}
$('evidence').onclick = () =>
  run(async () => {
    const data = await api('evidence', { q: $('search').value })
    if (mode !== 'weknora') return
    showDialog('原文检索')
    if (!data.length) $('detail').append(el('p', '没有匹配的原文'))
    for (const h of data)
      $('detail').append(
        el('h3', h.title || h.id),
        el('small', h.id + ' · ' + h.chunk),
        el('pre', h.text),
      )
  })
$('search').oninput = () => run(refresh)
async function start() {
  ticket++
  current = null
  catalog.clear()
  graph = []
  mode = $('source').value
  $('evidence').hidden = mode === 'local'
  $('new').hidden = $('import').hidden = mode !== 'local'
  $('search').value = ''
  for (const k of ['list', 'reader', 'relations']) $(k).replaceChildren()
  const pages = await refresh()
  if (pages?.length) await openPage(pages[0].id)
}
$('source').onchange = () => run(start)
window.onbeforeunload = (e) => {
  if (editing) e.preventDefault()
}
run(async () => {
  const status = await api('status')
  withKernel = status.kernel
  if (status.weknora) {
    const option = $('source').options[1]
    option.disabled = false
    option.textContent = 'WeKnora · 只读'
  }
  await start()
})
