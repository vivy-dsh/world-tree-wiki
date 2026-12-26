namespace TreeDecisions {
  export function render(host: HTMLElement, page, api, done) {
    const el = (tag: string, text = '') => {
      const node = document.createElement(tag)
      node.textContent = text
      return node
    }
    const panel = el('details')
    const status = el('p')
    status.setAttribute('role', 'status')
    const summary = el('summary', '判断依据与时间线')
    const current = el('div')
    const display = (data) => {
      current.replaceChildren(
        ...data.current.map((d) => el('p', d.scope + ' · ' + d.selected.quote)),
        ...data.history.map((d) =>
          el(
            'small',
            d.from.slice(0, 10) +
              ' · ' +
              d.scope +
              ' · ' +
              d.actor +
              ' · ' +
              d.reason +
              ' → ' +
              d.selected.quote,
          ),
        ),
      )
    }
    const details = el('div')
    const history = page.timeline ?? { current: [], history: [] }
    for (const d of history.current)
      details.append(el('p', '现行 · ' + d.scope + ' · ' + d.selected.quote))
    const form = el('div')
    function field(label, type = 'text', initial = '') {
      const wrap = el('label', label)
      const input = document.createElement('input')
      input.type = type
      input.value = initial
      wrap.append(input)
      form.append(wrap)
      return input
    }
    function button(label, fn) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'wt-btn'
      b.textContent = label
      b.onclick = async () => {
        b.disabled = true
        status.textContent = ''
        try {
          await fn()
        } catch (e) {
          status.textContent = e.message
        } finally {
          b.disabled = false
        }
      }
      form.append(b)
    }
    display(history)
    const at = field('生效时点（UTC）', 'date')
    const known = field('截至该日获知（UTC）', 'date')
    button('回看判断', async () => {
      const data = await api('timeline', {
        id: page.id,
        at: at.value,
        knownAt: known.value ? known.value + 'T23:59:59.999Z' : '',
      })
      display(data)
      status.textContent = data.current.length ? '回看版本 v' + data.revision : '没有适用的结论'
    })
    if (page.meta.claims.length && !page.stale) {
      const choice = document.createElement('select')
      choice.setAttribute('aria-label', '采信原句')
      page.meta.claims.forEach((f, i) => choice.add(new Option(f.quote, String(i))))
      form.append(el('strong', '新增裁决'), choice)
      const scope = field('适用范围')
      const from = field('生效日期', 'date')
      const reason = field('判断理由')
      button('发布裁决', async () => {
        if (!scope.value.trim() || !from.value || !reason.value.trim())
          throw Error('请填写范围、生效日期和理由')
        if (!confirm('发布选中原句为该范围的结论？其他证据保留供复查。')) return
        await api(
          'topic',
          {},
          {
            id: page.id,
            expected: page.version,
            claims: page.meta.claims,
            reason: reason.value,
            idempotencyKey: crypto.randomUUID(),
            decision: { index: +choice.value, scope: scope.value, from: from.value },
          },
        )
        await done()
      })
    }
    panel.append(summary, current, form, status)
    host.className = 'wt-decisions'
    host.replaceChildren(details, panel)
  }
}
