type Controls = {
  edit: HTMLFormElement
  dialog: HTMLDialogElement
  source: HTMLSelectElement
  body: HTMLTextAreaElement
  slug: HTMLInputElement
  file: HTMLInputElement
  search: HTMLInputElement
}
const $ = <K extends string>(id: K) =>
  document.getElementById(id) as K extends keyof Controls ? Controls[K] : HTMLButtonElement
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
let library = 'default',
  generation = 0
let withModel = false
let withKernel = false
let current,
  graphPages = [],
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
    if (e.name === 'AbortError') return
    $('dialog').close()
    $('error').textContent = e.message
    $('error').hidden = false
  }
}
async function api(route, params = {}, data?: unknown) {
  const seq = generation
  const path =
    route === 'libraries'
      ? './api/v2/libraries'
      : mode === 'local'
        ? './api/v2/libraries/' + library + '/' + route
        : './api/v1/' + route
  const url = path + '?' + new URLSearchParams({ ...params, source: mode })
  const res = await fetch(
    url,
    data
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
      : {},
  )
  const body = await res.json()
  if (seq !== generation) throw new DOMException('切库', 'AbortError')
  if (!res.ok) throw Error(body.error)
  return body
}
function pageName(id) {
  return catalog.get(id)?.title || id
}
function go(id) {
  $('dialog').close()
  return openPage(id)
}
function links(label, ids) {
  const section = el('section', '')
  section.append(el('small', label + ' · ' + ids.length))
  for (const id of ids) section.append(button(pageName(id), () => go(id), 'row'))
  if (!ids.length) section.append(el('span', '暂无关联'))
  $('relations').append(section)
}
let detachSpace: (() => void) | undefined
function clearSpace() {
  detachSpace?.()
  detachSpace = undefined
}
$('dialog').addEventListener('close', () => {
  if (!$('dialog').open) clearSpace()
})
function showDialog(title) {
  clearSpace()
  $('heading').textContent = title
  $('detail').replaceChildren()
  $('dialog').showModal()
}
function edit(id, body, version, extra: { raw?: string; token?: string; append?: boolean } = {}) {
  if (editing || mode !== 'local') return
  ticket++
  editing = { version, ...extra }
  $('save').hidden = !!(extra.token || extra.raw)
  $('stage').textContent = extra.token ? '更新草稿' : '存为草稿'
  $('edit').hidden = false
  $('reader').hidden = true
  $('action').textContent = version ? '编辑页面' : '新建页面'
  $('slug').value = id
  $('slug').readOnly = version > 0 || !!extra.token
  $('body').value = body
  for (const key of [
    'new',
    'import',
    'source',
    'graph',
    'maintain',
    'evidence',
    'settings',
    'jobs',
    'activity',
  ])
    $(key).disabled = true
  $(version ? 'body' : 'slug').focus()
}
function finish() {
  editing = null
  $('edit').hidden = true
  $('reader').hidden = false
  for (const key of [
    'new',
    'import',
    'source',
    'graph',
    'maintain',
    'evidence',
    'settings',
    'jobs',
    'activity',
  ])
    $(key).disabled = false
}
function highlight() {
  for (const b of $('list').children)
    b.classList.toggle('active', b.getAttribute('data-id') === current?.id)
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
  if (page.sourceStates?.length)
    bar.append(el('small', page.sourceStates.includes('detached') ? '部分来源已解绑' : '部分来源离线'))
  if (page.path) bar.append(el('small', page.path + (page.access === 'read' ? ' · 只读' : ' · 可写')))
  if (mode === 'local' && page.access !== 'read')
    bar.append(button('编辑页面', () => edit(id, page.manual ?? page.body, page.version)))
  const extras = el('details', '')
  extras.className = 'more-actions'
  extras.append(el('summary', '更多操作'))
  if (mode === 'local' && withKernel)
    extras.append(
      button('汇集多篇原文', async () => {
        const query = prompt('检索原文关键词', page.title)
        if (!query) return
        const id = page.meta.kind === 'topic' ? page.id : prompt('新主题页名称', query)
        if (!id) return
        const claims = await api('topic-preview', {}, { query, id })
        showDialog('主题预览 · ' + id)
        if (!claims.length) return $('detail').append(el('p', '未找到可发布的原句'))
        $('detail').append(
          el('p', '更换来源后，原裁决仅保留在历史中。'),
          ...claims.map((x) =>
            el(
              'p',
              pageName(x.ref.pageId) +
                (x.identity ? ' · 同名 ' + x.identity : '') +
                ' v' +
                x.ref.revision +
                ' · ' +
                x.quote,
            ),
          ),
          button('发布并替换来源列表', async () => {
            const confirmIds = claims.filter((x) => x.identity).map((x) => x.ref.pageId)
            if (confirmIds.length > 1 && !confirm('确定合并这些同名来源？')) return
            await api(
              'topic',
              {},
              {
                id,
                confirmIds,
                expected: page.meta.kind === 'topic' ? page.version : 0,
                claims,
                reason: '工作台主题编纂',
                idempotencyKey: crypto.randomUUID(),
              },
            )
            await refresh()
            await go(id)
          }),
        )
      }),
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
  if (mode === 'local') {
    if (page.hash)
      bar.append(
        button('查看原文', async () => {
          const { sources, chunks } = await api('original', { id, version: page.version })
          showDialog('来源 · ' + id + ' v' + page.version)
          for (const [i, raw] of sources.entries()) {
            const section = el('details', '')
            section.open = sources.length === 1
            section.append(el('summary', '资料 ' + (i + 1)), el('pre', raw))
            $('detail').append(section)
          }
          showChunks(chunks, $('detail'))
        }),
      )
    if (!page.path)
      extras.append(
        button('追加资料', () => pickFile(page, true)),
        button('替换来源', () => pickFile(page)),
        button('归档', async () => {
          if (confirm('归档「' + id + '」？可在草稿与维护中恢复。')) {
            await api('transition', {}, { action: 'archive', id, version: page.version })
            await start()
          }
        }),
      )
  }
  if (page.meta && !page.meta.claims.length) bar.append(button('整理知识', () => compilePanel(page)))
  if (page.meta)
    extras.append(
      ...(page.path
        ? []
        : [
            button('页面属性', () => propertiesPanel(page)),
            button('导出 Markdown', async () => {
              const mounts = (await api('mounts')).filter(
                (m) => m.state === 'active' && m.access === 'write',
              )
              showDialog('选择输出目录')
              if (!mounts.length) $('detail').append(el('p', '请先在知识库设置中授权可写目录'))
              for (const m of mounts)
                $('detail').append(
                  button(m.root, async () => {
                    const path = prompt('新文件相对路径', page.title + '.md')
                    if (path) {
                      await api(
                        'markdown',
                        {},
                        {
                          action: 'write',
                          mountId: m.id,
                          path,
                          body: page.body,
                          version: 0,
                          exported: true,
                          reason: '导出知识页',
                        },
                      )
                      $('dialog').close()
                      await refresh()
                    }
                  }),
                )
            }),
          ]),
      el(
        'small',
        (page.meta.folder || '未分类') + ' · ' + page.meta.slug + (page.meta.locked ? ' · 已锁定' : ''),
      ),
    )
  const article = el('article', '')
  article.innerHTML = page.html
  if (page.stale) article.prepend(el('p', '有 ' + page.stale + ' 条依据已更新，相关条款已隐藏。'))
  if (page.meta?.claims.length) {
    const list = el('section', '')
    list.append(el('h3', '核验来源'))
    for (const [i, fact] of page.meta.claims.entries()) {
      list.append(
        button(
          i +
            1 +
            ' · ' +
            fact.ref.pageId +
            ' · v' +
            fact.ref.revision +
            ' · 第 ' +
            fact.ref.chunkId +
            ' 段',
          async () => {
            const hit = await api('resolve', {}, { ref: fact.ref })
            showDialog('核验原文')
            $('detail').append(
              el('blockquote', fact.quote),
              el('pre', hit.text),
              button('打开资料', () => go(fact.ref.pageId)),
            )
          },
        ),
      )
    }
    article.append(list)
  }
  for (const a of article.querySelectorAll('a')) {
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
  }
  if (!article.querySelector('h1')) article.prepend(el('h1', page.title))
  for (const a of article.querySelectorAll('a[href]')) {
    const key = a.getAttribute('href').split('#')[0].replace(/\.md$/i, '')
    const target = page.targets?.[key]
    if (typeof target === 'string' && page.edges.includes(target))
      a.replaceWith(button(a.textContent, () => go(target), 'link'))
  }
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
          const dest =
            page.targets?.[target] && page.edges.includes(page.targets[target])
              ? page.targets[target]
              : page.edges.find((e) => e === target || pageName(e) === target)
          return dest ? button(label || target, () => go(dest), 'link') : x
        }),
      )
  }
  if (page.timeline) {
    const temporal = el('div', '')
    TreeDecisions.render(temporal, page, api, () => openPage(id))
    article.prepend(temporal)
  }
  $('reader').replaceChildren(bar, ...(extras.childElementCount > 1 ? [extras] : []), article)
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
          'v' +
            h.version +
            ' · ' +
            h.saved +
            ' UTC' +
            ({
              publish: ' · 发布',
              archive: ' · 归档',
              unarchive: ' · 取消归档',
              restore: ' · 恢复 v' + h.restored,
            }[h.action] || ''),
          async () => {
            if (editing) return
            const old = await api('page', { id, version: h.version })
            if (current !== page) return
            showDialog('版本 ' + h.version)
            $('detail').append(el('pre', old.body))
            if (h.version !== page.version && h.action !== 'archive')
              $('detail').append(
                button(
                  '恢复为新版本',
                  () => {
                    $('dialog').close()
                    return save({ id, body: old.body, restore: h.version, version: page.version })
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
  graphPages = data.pages
  graph = data.graph
  $('count').textContent =
    (q ? '检索结果' : '知识目录') + ' · ' + data.pages.length + (mode === 'weknora' ? '（前 50 页）' : '')
  const list = $('list')
  list.onscroll = null
  list.scrollTop = 0
  for (const p of data.pages) catalog.set(p.id, p)
  const large = data.pages.length > 120
  list.classList.toggle('windowed', large)
  function draw() {
    const first = large ? Math.max(0, Math.floor(list.scrollTop / 60) - 4) : 0
    const rows = large ? data.pages.slice(first, first + 24) : data.pages
    const spacer = (n) => {
      const d = el('div', '')
      d.style.height = n * 60 + 'px'
      return d
    }
    const children = [spacer(first)]
    for (const p of rows) {
      const b = button(p.title, () => go(p.id), 'row')
      if (p.path) b.append(el('small', p.path))
      else if (p.meta?.folder) b.append(el('small', p.meta.folder))
      b.dataset.id = p.id
      if (q)
        b.append(
          el(
            'small',
            p.reason === 'neighbor' ? '经 ' + pageName(p.from) + ' 发现' : p.match || '直接命中',
          ),
        )
      children.push(b)
    }
    list.replaceChildren(...children, spacer(data.pages.length - first - rows.length))
    highlight()
  }
  draw()
  if (large) list.onscroll = draw
  document.getElementById('wt-guide')?.remove()
  if (mode === 'local' && !q && data.pages.length) {
    const guide = el('details', '')
    guide.append(el('summary', '项目导览'))
    for (const p of data.pages
      .filter((p) => p.stale || p.meta?.kind === 'topic' || p.meta?.recordedAt)
      .sort(
        (a, b) =>
          Number(!!b.stale) - Number(!!a.stale) ||
          String(b.meta?.recordedAt || '').localeCompare(String(a.meta?.recordedAt || '')),
      )
      .slice(0, 10))
      guide.append(
        button(
          (p.stale
            ? '需复核'
            : p.meta?.judgments?.length
              ? '裁决'
              : p.meta?.kind === 'topic'
                ? '主题'
                : '更新') +
            ' · ' +
            p.title,
          () => go(p.id),
          'row',
        ),
      )
    guide.id = 'wt-guide'
    if (guide.childElementCount > 1) list.before(guide)
  }
  if (q && mode === 'local')
    $('list').prepend(
      button('探索遗漏线索', async () => {
        const r = await api(
          'explore',
          {},
          {
            task: q,
            semantic: true,
            known: data.pages
              .filter((p) => p.reason === 'direct')
              .slice(0, 3)
              .map((p) => p.id),
          },
        )
        showDialog('探索遗漏线索')
        $('detail').append(
          el('p', r.items.length ? '共享引用只表示线索，请查阅原文。' : '没有发现新的线索'),
          ...r.items.map((x) =>
            button(
              x.title + (x.identity ? ' · ' + x.identity : '') + ' · ' + x.reason + ' · ' + x.excerpt,
              () => go(x.id),
              'row',
            ),
          ),
        )
      }),
    )
  if (!data.pages.length) $('list').append(el('p', q ? '没有匹配的页面' : '还没有页面'))
  if (!data.pages.length && q)
    $('list').append(
      button('清除搜索', () => {
        $('search').value = ''
        return refresh()
      }),
    )
  highlight()
  return data.pages
}
async function save(data) {
  if (current?.mountId && current.id === data.id && data.version)
    await api(
      'markdown',
      {},
      { ...data, mountId: current.mountId, reason: '独立工作台编辑', action: 'write' },
    )
  else await api('pages', {}, data)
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
  if (editing.token || editing.raw) {
    $('stage').click()
    return
  }
  run(() => save({ id: $('slug').value.trim(), body: $('body').value, version: editing.version }))
}
$('edit').addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    if (!e.repeat) $('edit').requestSubmit()
  }
})
$('cancel').onclick = () => {
  finish()
  $('error').hidden = true
}
$('new').onclick = () => edit('', '# ', 0)
let replacing, appending
function pickFile(page, append = false) {
  appending = append
  replacing = page
  $('file').click()
}
$('import').onclick = () => pickFile(null)
$('file').onchange = () =>
  run(async () => {
    const f = $('file').files[0]
    $('file').value = ''
    if (!f) return
    if (f.size > 262144) throw Error('文件超过 256 KiB')
    const raw = await f.text()
    if (!raw.trim()) throw Error('原文为空')
    edit(
      replacing?.id ?? f.name.replace(/\.(md|markdown)$/i, ''),
      appending ? (replacing.manual ?? replacing.body) + '\n\n' + raw : raw,
      replacing?.version ?? 0,
      { raw, append: appending },
    )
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
  if (!graph.length) return $('detail').append(el('p', '没有可展示的页面'))
  const holder = document.createElement('div')
  const modes = ['立体空间', '经典平面'].map((label, i) =>
    button(label, () => {
      TreeSpace.remember(!i)
      render(!i)
    }),
  )
  function render(space: boolean) {
    clearSpace()
    modes.forEach((b, i) => {
      b.className = space === !i ? 'active' : ''
      b.setAttribute('aria-pressed', String(space === !i))
    })
    holder.className = space ? 'wt-space' : ''
    if (space) detachSpace = TreeSpace.mount(holder, graph, current?.id, (id) => run(() => go(id)))
    else holder.replaceChildren(canvas)
  }
  const pages = graphPages
  const atlas = Atlas.build(pages)
  const community = document.createElement('select')
  community.setAttribute('aria-label', '知识社区')
  community.add(new Option('选择社区查看成员', ''))
  for (const g of atlas.groups) community.add(new Option(g.title, g.id))
  const members = el('details', '')
  community.onchange = () => {
    const list = pages.filter((p) => atlas.member(p.id) === community.value)
    members.replaceChildren(
      el('summary', '社区成员 · ' + list.length),
      ...list.map((p) => button(p.title, () => go(p.id))),
    )
    members.open = true
  }
  $('detail').append(...modes, community, holder, members)
  render(TreeSpace.preferred())
}
$('evidence').onclick = () =>
  run(async () => {
    const data = await api('evidence', { q: $('search').value })
    if (editing) return
    showDialog('原文检索')
    if (!data.length) $('detail').append(el('p', '没有匹配的原文'))
    for (const h of data)
      $('detail').append(
        el('h3', h.title || h.id),
        el('small', h.id + (h.version ? ' · v' + h.version : '') + ' · 第 ' + h.chunk + ' 段'),
        el('pre', h.text),
      )
  })
$('search').oninput = () => run(refresh)
async function start() {
  ticket++
  current = null
  catalog.clear()
  graphPages = []
  graph = []
  generation++
  mode = $('source').value === 'weknora' ? 'weknora' : 'local'
  library = mode === 'local' ? $('source').value : 'default'
  $('workspace').hidden = mode !== 'local'
  $('detail').replaceChildren()
  $('error').hidden = true
  for (const k of ['list', 'reader', 'relations']) $(k).replaceChildren()
  if (mode === 'local') await updatePolicy()
  $('evidence').hidden = false
  $('maintain').hidden = mode !== 'local'
  $('new').hidden = $('import').hidden = mode !== 'local'
  $('search').value = ''
  for (const k of ['list', 'reader', 'relations']) $(k).replaceChildren()
  const pages = await refresh()
  if (pages?.length) await openPage(pages[0].id)
  else if (pages && mode === 'local') {
    const welcome = el('section', '')
    welcome.className = 'welcome'
    welcome.append(
      el('h2', '从哪里开始？'),
      el('p', '写下第一篇笔记，或添加已有的 Markdown 资料。'),
      button('新建笔记', () => $('new').click(), 'primary'),
      button('导入文件', () => pickFile(null)),
      button('连接文件夹', settingsPanel),
    )
    $('reader').replaceChildren(welcome)
  }
}
$('source').onchange = () => run(start)
window.onbeforeunload = (e) => {
  if (editing) e.preventDefault()
}
run(async () => {
  await loadSpaces(new URLSearchParams(location.search).get('library') || 'default')
  const status = await api('status')
  withModel = status.model
  withKernel = status.kernel
  if (status.weknora) {
    $('source').add(new Option('WeKnora · 只读', 'weknora'))
  }
  await start()
})
$('stage').onclick = () =>
  run(async () => {
    const { version, token, raw, append } = editing
    const body = $('body').value
    const id = $('slug').value.trim()
    $('stage').disabled = true
    try {
      const result = await api('drafts', {}, { id, version, body, token, raw, append })
      if (!editing) return
      if ($('body').value !== body || $('slug').value.trim() !== id)
        throw Error('提交时编辑内容有变化，先前草稿已存入「草稿与维护」。')
      finish()
      await review(result.token)
    } finally {
      $('stage').disabled = false
    }
  })
function showChunks(chunks, parent) {
  const list = el('details', '')
  list.append(el('summary', '片段引用 · ' + chunks.length))
  for (const [i, c] of chunks.entries())
    list.append(el('small', '〔原文 ' + (i + 1) + '〕 · 资料 ' + (c.source ?? 1)), el('pre', c.text))
  parent.append(list)
}
async function review(token) {
  const d = await api('draft', { token })
  const stale = d.base !== d.current
  showDialog('发布复核 · ' + d.id)
  const detail = $('detail')
  detail.append(el('small', '基于 v' + d.base + ' · 原文 ' + d.report.count + ' 段'))
  if (stale) detail.append(el('p', '当前已是 v' + d.current + '。请对照现版，合并后更新草稿。'))
  if (d.report.quality?.repeated) detail.append(el('p', '正文存在重复段落，请核对。'))
  const matches = Object.keys(d.report.matches ?? {})
  if (matches.length) detail.append(el('p', '相似页面 · ' + matches.join('、')))
  if (d.current) {
    if (!d.existing) detail.append(el('p', '请先恢复归档页面'))
    else {
      const before = el('details', '')
      before.append(el('summary', '查看当前已发布版本'), el('pre', d.existing))
      detail.append(before)
    }
  }
  const source = el('details', '')
  source.append(el('summary', '查看导入原文'), el('pre', d.raw))
  detail.append(source)
  showChunks(d.chunks, detail)
  detail.append(el('pre', d.body))
  const actions = el('div', '')
  actions.className = 'bar'
  const generate = async (mode) => {
    const result = await api('generate', {}, { mode, token })
    if (!$('dialog').open || !detail.contains(actions) || editing) return
    $('dialog').close()
    edit(d.id, result.body, d.current, { token })
  }
  actions.append(button('提取摘要', () => generate('extract')))
  if (withModel && withKernel) actions.append(button('本地模型改写', () => generate('model')))
  actions.append(
    button('继续编辑', () => {
      $('dialog').close()
      edit(d.id, d.body, d.current, { token })
    }),
    button('丢弃草稿', async () => {
      if (!confirm('确认丢弃草稿？')) return
      await api('transition', {}, { action: 'discard', token })
      await maintain()
    }),
  )
  if (!stale)
    actions.append(
      button(
        '发布页面',
        async () => {
          const p = await api('transition', {}, { action: 'publish', token })
          $('dialog').close()
          $('search').value = ''
          await refresh()
          await openPage(p.id)
        },
        'primary',
      ),
    )
  detail.append(actions)
}
async function maintain() {
  const { drafts, archived, issues } = await api('maintenance')
  showDialog('草稿与维护')
  const detail = $('detail')
  detail.append(el('h3', '待发布 · ' + drafts.length))
  for (const d of drafts)
    detail.append(
      button(
        d.id + ' · ' + (d.base !== d.current ? '需合并' : d.saved + ' UTC'),
        () => review(d.token),
        'row',
      ),
    )
  detail.append(el('h3', '归档 · ' + archived.length))
  for (const { id, version } of archived)
    detail.append(
      button(
        '恢复 · ' + id,
        async () => {
          await api('transition', {}, { action: 'unarchive', id, version })
          $('dialog').close()
          $('search').value = ''
          await refresh()
          await openPage(id)
        },
        'row',
      ),
    )
  detail.append(el('h3', '链接巡检 · ' + issues.length))
  for (const p of issues) detail.append(button(p.id + ' · ' + p.issue, () => go(p.id), 'row'))
}
$('maintain').onclick = () => run(maintain)
const policies = { off: '禁止访问', read: '仅读取', draft: '读取与草稿', auto: '自治发布与回滚' }
function field<K extends keyof HTMLElementTagNameMap = 'input'>(
  parent: HTMLElement,
  label: string,
  value = '',
  tag: K = 'input' as K,
): HTMLElementTagNameMap[K] {
  const wrap = el('label', label),
    input = document.createElement(tag)
  if ('value' in input) input.value = value
  wrap.className = 'field'
  wrap.append(input)
  parent.append(wrap)
  return input
}
async function updatePolicy() {
  const p = await api('settings')
  $('policy').textContent =
    '默认权限 · ' + policies[p.mode] + (p.grants.length ? ' · ' + p.grants.length + ' 个例外' : '')
}
async function loadSpaces(next = 'default') {
  const libs = await api('libraries')
  const remote = Array.from($('source').options).find((o) => o.value === 'weknora')
  $('source').replaceChildren(...libs.map((l) => new Option(l.name, l.id)))
  if (remote) $('source').add(remote)
  $('source').value = libs.some((l) => l.id === next) ? next : 'default'
}
async function settingsPanel() {
  const p = await api('settings')
  showDialog('知识库设置')
  const root = $('detail')
  let box: HTMLElement = root
  function group(label) {
    const details = el('details', '')
    details.className = 'advanced'
    details.append(el('summary', label))
    root.append(details)
    return details
  }
  box.append(
    el('small', '当前库 · ' + $('source').selectedOptions[0].text),
    el(
      'p',
      p.model
        ? '编纂模型 · ' + p.model + (p.managed ? '（本机按需启动）' : '（本机服务）')
        : '未配置编纂模型，仍可手动编辑和检索',
    ),
    el('small', p.project ? '项目自治 · ' + p.project.root : 'Agent 默认权限 · ' + policies[p.mode]),
  )
  box.append(
    el('h3', '连接本地文件夹'),
    el('p', 'Markdown 文件随本地更新，默认只读。已授权的 Agent 可以检索原文。'),
  )
  const folder = field(box, '可信目录绝对路径', '')
  async function manage(data) {
    await api('mounts', {}, data)
    await refresh()
    await settingsPanel()
  }
  box.append(button('连接文件夹', () => manage({ action: 'bind', root: folder.value })))
  for (const m of p.mounts ?? []) {
    const id = m.id
    box.append(
      el(
        'p',
        m.root +
          ' · ' +
          { active: '已连接', offline: '离线', revoked: '已撤权', detached: '已解绑' }[m.state] +
          ' · ' +
          m.count +
          ' 篇',
      ),
    )
    if (m.state === 'active') {
      const select = document.createElement('select')
      for (const [k, v] of Object.entries({ demand: '按需编纂', manual: '手动编纂', auto: '自动编纂' }))
        select.append(new Option(v, k, false, m.strategy === k))
      select.onchange = () =>
        run(() => {
          if (
            select.value !== 'auto' ||
            confirm('自动整理全部现有和新增文档？受单任务和全库每日预算限制。')
          )
            return manage({ action: 'policy', id, access: m.access, strategy: select.value })
          select.value = m.strategy
        })
      box.append(
        select,
        button(m.access === 'read' ? '允许写回' : '改为只读', () => {
          if (m.access === 'write' || confirm('授权自治 Agent 创建、修改、删除目录内 Markdown？'))
            return manage({
              action: 'policy',
              id,
              strategy: m.strategy,
              access: m.access === 'read' ? 'write' : 'read',
            })
        }),
      )
      if (m.access === 'write')
        box.append(
          button('文件历史', async () => {
            const items = await api('markdown', {}, { action: 'history', mountId: id })
            showDialog('文件历史')
            for (const x of items)
              $('detail').append(
                button(x.path + ' · ' + x.reason + ' · ' + x.at + ' · 回滚', async () => {
                  if (confirm('撤回此次修改？')) {
                    await api(
                      'markdown',
                      {},
                      { action: 'revert', mountId: id, operationId: x.operationId },
                    )
                    await refresh()
                    await settingsPanel()
                  }
                }),
              )
          }),
        )
    }
    if (m.state === 'active' || m.state === 'offline')
      box.append(
        button('解绑', () => confirm('移除原文索引并保留知识？') && manage({ action: 'detach', id })),
      )
    else box.append(button('重新连接', () => manage({ action: 'reconnect', id })))
    if (m.state !== 'revoked')
      box.append(button('撤权', () => confirm('隔离相关知识？') && manage({ action: 'revoke', id })))
  }
  if (p.projectCapable) {
    box = group('项目授权 · ' + (p.project ? (p.project.online ? '已绑定' : '暂停访问') : '未绑定'))
    box.append(
      el('p', '受信任的主会话和委派 Agent 可直接发布和撤销。绑定会清除原有会话权限，不自动扫描源码。'),
    )
    const project = field(box, '项目根目录', p.project?.root ?? '')
    project.disabled = !!p.project
    if (p.project) {
      for (const [kind, title] of [
        ['code', '源码依赖'],
        ['git', 'Git 历史'],
      ]) {
        const enabled = !p.project[kind]
        box.append(
          button((enabled ? '启用' : '关闭') + title, async () => {
            if (
              enabled &&
              !confirm(
                kind === 'git'
                  ? '允许查看最近 50 个提交的共同变更路径，包含已删除文件名？'
                  : '允许只读解析项目 JS/TS 静态依赖？',
              )
            )
              return
            await api('project', {}, { action: 'sources', id: p.project.id, kind, enabled })
            await settingsPanel()
          }),
        )
      }
      if (p.project.code || p.project.git) {
        const q = field(box, '项目文件名', '')
        const output = el('div', '')
        box.append(
          button('查找依赖', async () => {
            const r = await api('source-map', { q: q.value })
            output.replaceChildren(
              el('p', r.total + ' 个依赖' + (r.limited ? ' · 扫描受限' : '')),
              ...r.links.map((l) => el('p', l.from + ' 第 ' + l.line + ' 行 → ' + l.to)),
              ...r.history.map((x) =>
                el('p', '共同变更线索 ' + x.commit.slice(0, 8) + ' · ' + x.paths.join('、')),
              ),
            )
          }),
          output,
        )
      }
    }
    box.append(
      button(p.project ? '撤销项目授权' : '绑定项目', async () => {
        if (
          !confirm(
            p.project
              ? '撤销项目并关闭本库 Agent 访问？'
              : '允许项目 Agent 自主管理本库并清除现有会话授权？',
          )
        )
          return
        await api(
          'project',
          {},
          p.project
            ? { action: 'revoke', id: p.project.id }
            : { action: 'bind', root: project.value.trim() },
        )
        await updatePolicy()
        await settingsPanel()
      }),
    )
  }
  if (!p.project) {
    box = group('Agent 访问权限 · ' + policies[p.mode])
    const scope = field(box, '私有会话 ID（* 表示所有私有主会话）', '*')
    const select = field(box, '访问级别', '', 'select')
    for (const [id, title] of Object.entries(policies)) select.add(new Option(title, id))
    select.value = p.mode
    const apply = button(
      '保存授权',
      async () => {
        if (!confirm('修改 ' + scope.value + ' 的权限？设置 * 将清除单独授权。自治允许直接改写并撤销。'))
          return
        await api('grant', {}, { mode: select.value, actor: scope.value })
        await updatePolicy()
        await settingsPanel()
      },
      'primary',
    )
    box.append(el('p', '新库默认禁止 Agent 访问。自治仅限已授权范围。资料不会自动发送给模型。'), apply)
    for (const g of p.grants) box.append(el('p', g.actor + ' · ' + policies[g.mode]))
  }
  box = group('知识库与备份 · ' + p.backups.length + ' 份')
  const title = field(box, '新库名称')
  async function create(backup?: string) {
    const result = await api('libraries', {}, { name: title.value, backup })
    $('dialog').close()
    await loadSpaces(result.id)
    await start()
  }
  box.append(
    button('创建知识库', () => create()),
    button('创建备份', async () => {
      await api('backup', {}, {})
      await settingsPanel()
    }),
  )
  for (const b of p.backups)
    box.append(button('恢复为新库 · ' + b.saved + ' UTC', () => create(b.id), 'row'))
  box = group('整理预算 · 今日剩余 ' + p.usage.remaining.toLocaleString() + ' Token')
  box.append(
    el(
      'p',
      '今日已用 ' +
        p.usage.used +
        ' · 预留 ' +
        p.usage.held +
        ' · 剩余 ' +
        p.usage.remaining +
        ' Token（UTC 零点重置）。其余上限按任务计量。',
    ),
  )
  const inputs = Object.entries({
    dailyTokens: '全库每日 Token',
    tokens: '单任务 Token',
    pages: '页面上限',
    calls: '调用次数',
    seconds: '运行秒数',
    money: '金额上限（元，可空）',
    inputPrice: '输入单价（元/百万 Token）',
    outputPrice: '输出单价（元/百万 Token）',
  }).map(([k, label]) => [k, field(box, label, String(p.budget[k] ?? ''))] as const)
  box.append(
    button('保存预算', async () => {
      await api(
        'budget',
        {},
        {
          ...Object.fromEntries(
            inputs.map(([k, node]) => [k, node.value.trim() === '' ? null : Number(node.value)]),
          ),
        },
      )
      await settingsPanel()
    }),
  )
  box = group('最近授权和活动')
  for (const e of p.events)
    box.append(el('p', e.saved + ' · ' + e.actor + ' · ' + e.action + ' · ' + e.detail))
}
function propertiesPanel(page) {
  showDialog('页面属性')
  const d = $('detail'),
    slug = field(d, '名称（原名称保留作别名）', page.meta.slug),
    folder = field(d, '目录', page.meta.folder),
    aliases = field(d, '别名，用逗号分隔', page.meta.aliases.join(','))
  const lock = field(d, '保护人工修改')
  lock.type = 'checkbox'
  lock.checked = page.meta.locked
  d.append(
    el('small', '稳定标识 · ' + page.id),
    button(
      '保存属性',
      async () => {
        await api(
          'apply',
          {},
          {
            reason: '调整页面属性',
            idempotencyKey: crypto.randomUUID(),
            changes: [
              {
                op: slug.value === page.meta.slug ? 'metadata' : 'rename',
                pageId: page.id,
                expected: page.version,
                slug: slug.value,
                aliases: aliases.value
                  .split(/[,，]/)
                  .map((x) => x.trim())
                  .filter(Boolean),
                folder: folder.value,
                locked: lock.checked,
              },
            ],
          },
        )
        $('dialog').close()
        await refresh()
        await openPage(page.id)
      },
      'primary',
    ),
  )
}
async function activities() {
  const rows = await api('operations')
  showDialog('变更记录')
  const d = $('detail')
  const search = field(d, '搜索页面、操作者、日期或理由')
  const list = el('section', '')
  d.append(list)
  function filter() {
    const hits = rows.filter((r) => JSON.stringify(r).includes(search.value))
    list.replaceChildren()
    if (!hits.length) list.append(el('p', '暂无记录'))
    for (const op of hits)
      list.append(
        button(
          op.saved + ' · ' + op.actor + ' · ' + op.reason + ' · ' + op.items.length + ' 页',
          () => inspect(op.operationId),
          'row',
        ),
      )
  }
  search.oninput = filter
  filter()
}
async function inspect(id) {
  const op = await api('detail', { id })
  showDialog('变更与撤销预览')
  const d = $('detail')
  d.append(el('small', op.actor + ' · ' + op.operationId), el('h3', op.reason))
  if (op.reverts) d.append(button('查看原操作', () => inspect(op.reverts)))
  for (const r of op.evidence)
    d.append(
      button('核验依据 · ' + r.pageId + ' v' + r.revision, async () => {
        try {
          const v = await api('resolve', {}, { ref: r })
          d.append(el('pre', v.text ?? v.body))
        } catch (e) {
          d.append(el('p', e.message))
        }
      }),
    )
  let conflict = false
  for (const i of op.items) {
    const stale = i.current.version !== i.after
    conflict ||= stale
    d.append(el('h3', i.id + ' · v' + i.before + ' → v' + i.after + (stale ? ' · 后续有修改' : '')))
    const grid = el('div', '')
    grid.className = 'compare'
    for (const [label, p] of [
      ['原基准', i.base],
      ['提交结果', i.written],
      ...(stale ? [['当前版本', i.current]] : []),
    ]) {
      const col = el('section', '')
      col.append(
        el('small', label + (p?.archived ? ' · 归档' : '')),
        el('pre', p?.body ?? '新建'),
        el('small', p ? JSON.stringify(p.meta) : '撤销时归档'),
      )
      grid.append(col)
    }
    d.append(grid)
    if (stale && !i.current.archived)
      d.append(
        button('以当前版为基准编辑合并', () => {
          $('dialog').close()
          edit(i.id, i.current.body, i.current.version)
        }),
      )
  }
  if (conflict) {
    d.append(el('p', '存在版本冲突，整批保持不变。请对照各版本手动合并。'))
    return
  }
  d.append(
    button(
      op.reverts ? '重做整批' : '撤销整批',
      async () => {
        if (!confirm('为本批所有对象创建逆向修订？')) return
        const receipt = await api(
          'revert',
          {},
          { operationId: id, idempotencyKey: crypto.randomUUID(), reason: '工作台撤销 ' + id },
        )
        $('dialog').close()
        await start()
        await inspect(receipt.operationId)
      },
      'primary',
    ),
  )
}
$('settings').onclick = () => run(settingsPanel)
$('activity').onclick = () => run(activities)
const phases = {
  queued: '等待',
  extracting: '提取中',
  resolving: '身份核对',
  planning: '规划中',
  validating: '校验中',
  committing: '发布中',
  completed: '已完成',
  no_change: '无变化',
  preview: '待发布',
  interrupted: '已中断',
  blocked: '已暂停',
  failed: '失败',
  cancelled: '已取消',
}
async function compilePanel(page) {
  const { pages } = await api('pages')
  showDialog('整理知识')
  const d = $('detail')
  d.append(el('p', '所选资料的原文将交给已配置的本机模型。自动条款与人工正文分开保存。'))
  const choices = pages
    .filter((p) => !p.meta.claims.length && !p.meta.target)
    .map((p) => {
      const input = field(d, p.title + ' · ' + p.id + ' v' + p.version)
      input.type = 'checkbox'
      input.checked = p.id === page.id
      return { input, ref: p.ref }
    })
  const reason = field(d, '变更依据', '依据最新资料编纂条款')
  const key = crypto.randomUUID()
  async function submit(mode: string) {
    const sources = choices.filter((c) => c.input.checked).map((c) => c.ref)
    if (!sources.length) throw Error('请至少选择一份资料')
    if (mode === 'retract' && !confirm('将归档所选来源，并撤回对应的自动条款。确认继续？')) return
    const result = await api('compile', {}, { sources, mode, reason: reason.value, idempotencyKey: key })
    await jobPanel(result.id)
  }
  if (withModel)
    d.append(
      el('p', '先预览要点和来源，确认后再发布。预览也会使用模型额度。'),
      button('预览整理结果', () => submit('preview'), 'primary'),
      button('直接发布', () => confirm('跳过预览并直接发布整理结果？') && submit('publish')),
    )
  else d.append(el('p', '未配置本地模型，可用离线摘要、人工编辑或撤回来源。'))
  d.append(button('撤回来源', () => submit('retract')))
}
function cost(j) {
  return [
    j.calls + ' 次调用',
    '复用 ' + j.reused + ' 段',
    '输入 ' + j.input,
    '输出 ' + j.output,
    (j.estimated ? '估算' : '已报告') + ' Token',
    j.reserved ? '未确认预留 ' + j.reserved : '',
    Math.round(j.elapsed / 100) / 10 + ' 秒',
    j.cost == null ? '价格未知' : '约 ' + j.cost.toFixed(6) + ' 元',
  ]
    .filter(Boolean)
    .join(' · ')
}
async function jobList() {
  const rows = await api('jobs')
  showDialog('整理任务')
  const d = $('detail')
  if (!rows.length) d.append(el('p', '从资料页点击「整理知识」开始。'))
  for (const j of rows)
    d.append(
      button(
        phases[j.state] + ' · ' + j.sources.map((s) => s.pageId).join('、') + ' · ' + j.actor,
        () => jobPanel(j.id),
        'row',
      ),
      el('small', cost(j)),
    )
}
async function jobPanel(id) {
  const j = await api('job', { id })
  showDialog('整理任务 · ' + phases[j.state])
  const d = $('detail'),
    stamp = el(
      'small',
      new Date(j.created).toLocaleString() + ' · ' + (j.model ?? '无模型') + ' · ' + j.actor,
    )
  d.append(
    stamp,
    el('p', j.reason),
    el('small', cost(j)),
    el('p', '资料 · ' + j.sources.map((s) => s.pageId + ' v' + s.revision).join('、')),
  )
  if (j.error) d.append(el('p', j.error))
  for (const page of j.plan) {
    d.append(
      el('h3', (page.op === 'create' ? '新建' : '更新') + ' · ' + page.id + ' / v' + page.expected),
    )
    for (const item of page.items)
      d.append(
        el('blockquote', item.quote),
        el('small', item.ref.pageId + ' · 第 ' + item.ref.chunkId + ' 段'),
      )
  }
  const act = async (action) => {
    await api('job', {}, { id, action })
    await jobPanel(id)
  }
  if (j.operationId) {
    d.append(button('查看变更与回滚', () => inspect(j.operationId), 'primary'))
    await refresh()
    if (current && catalog.has(current.id) && j.mode !== 'retract') await openPage(current.id)
    else if (j.mode === 'retract') {
      current = null
      $('reader').replaceChildren()
      $('relations').replaceChildren()
    }
  } else if (j.state === 'preview') d.append(button('发布计划', () => act('publish'), 'primary'))
  else if (['failed', 'interrupted', 'blocked'].includes(j.state))
    d.append(button('从检查点继续', () => act('resume')))
  else if (!['cancelled', 'no_change'].includes(j.state)) {
    setTimeout(() => {
      if ($('dialog').open && stamp.isConnected) run(() => jobPanel(id))
    }, 900)
  }
  if (!['cancelled', 'completed', 'no_change'].includes(j.state))
    d.append(button('取消任务', () => act('cancel')))
  d.append(button('全部任务', jobList))
}
$('jobs').onclick = () => run(jobList)
