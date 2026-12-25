;(
  window as unknown as Window & { __ModuleLoader__: { load(definition: unknown): void } }
).__ModuleLoader__.load({
  id: 'dsh-world-tree',
  factory: (require) => {
    const React = require('react')
    const { createElement: h, useCallback, useEffect, useRef, useState } = React
    const TITLE = '世界树'
    const PANEL_ID = 'world-tree'
    const CSS = `.wt-panel{--wt-line:var(--dsw-alias-border-l2,rgba(127,127,127,.24));--wt-line-strong:var(--dsw-alias-border-l3,rgba(127,127,127,.4));--wt-brand:var(--dsw-alias-brand-primary,#2f6fed);--wt-ok:var(--dsw-alias-state-success-primary,#1a7f4b);--wt-warn:var(--dsw-alias-state-warn-primary,#a86a00);--wt-bad:var(--dsw-alias-state-error-primary,#c43b3b);--wt-fg:var(--dsw-alias-label-primary,#1f2329);--wt-fg2:var(--dsw-alias-label-secondary,rgba(0,0,0,.64));--wt-fg3:var(--dsw-alias-label-tertiary,rgba(0,0,0,.46));--wt-bg:var(--dsw-alias-bg-base,#fff);--wt-bg1:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.04));--wt-bg2:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.08));height:100%;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;background:var(--wt-bg);color:var(--wt-fg);font:13.5px/1.55 -apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}
.wt-panel *{box-sizing:border-box}
.wt-panel h1,.wt-panel h2,.wt-panel h3,.wt-panel p{margin:0}
.wt-head{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding:15px 22px 13px;border-bottom:1px solid var(--wt-line);background:linear-gradient(135deg,color-mix(in srgb,var(--wt-brand) 10%,transparent),color-mix(in srgb,var(--wt-brand) 5%,transparent) 58%,transparent)}
.wt-kicker{margin:0 0 2px;font-size:10.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--wt-fg3)}
.wt-head h1{font-size:19px;font-weight:660;letter-spacing:.01em}
.wt-sub{margin-top:3px;font-size:12px;color:var(--wt-fg2);max-width:660px}
.wt-dots{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px 12px;padding-top:2px;max-width:54%}
.wt-dot{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--wt-fg2);white-space:nowrap}
.wt-dot::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--wt-fg3);box-shadow:0 0 0 3px rgba(127,127,127,.12);flex:none}
.wt-dot.ok::before{background:var(--wt-ok);box-shadow:0 0 0 3px rgba(26,127,75,.16)}
.wt-dot.warn::before{background:var(--wt-warn);box-shadow:0 0 0 3px rgba(168,106,0,.16)}
.wt-dot.bad::before{background:var(--wt-bad);box-shadow:0 0 0 3px rgba(196,59,59,.16)}
.wt-tabs{flex:none;display:flex;gap:2px;padding:0 14px;margin-top:8px;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;border-bottom:1px solid var(--wt-line);background:var(--wt-bg1)}
.wt-tabs::-webkit-scrollbar{display:none}
.wt-tab{flex:none;appearance:none;background:none;border:0;border-bottom:2px solid transparent;border-radius:6px 6px 0 0;margin:0;padding:9px 12px 7px;font:inherit;font-size:12.5px;font-weight:500;color:var(--wt-fg2);cursor:pointer;transition:background .15s,color .15s,border-color .15s}
.wt-tab:hover{background:rgba(127,127,127,.08);color:var(--wt-fg)}
.wt-tab.on{color:var(--wt-brand);border-bottom-color:var(--wt-brand);font-weight:650}
.wt-tab:focus-visible{outline:2px solid var(--wt-brand);outline-offset:-2px}
.wt-body{flex:1;min-height:0;overflow:auto;padding:14px 20px 26px;scrollbar-gutter:stable}
.wt-stack{display:flex;flex-direction:column;gap:13px;width:100%;max-width:1060px;margin:0 auto;outline:0}
.wt-frame{border:0;width:100%;height:max(540px,calc(100vh - 205px));border-radius:12px}
.wt-stack[hidden]{display:none}
.wt-card{margin:0;padding:13px 15px 15px;border:1px solid var(--wt-line);border-radius:12px;background:var(--wt-bg1);box-shadow:0 1px 2px rgba(16,24,40,.04);min-width:0}
.wt-card-title{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px;font-weight:660;margin-bottom:6px}
.wt-card-note{margin-bottom:8px;font-size:12px;color:var(--wt-fg2)}
.wt-row{display:flex;flex-wrap:wrap;align-items:flex-end;gap:7px;min-width:0}
.wt-field{display:flex;flex-direction:column;gap:4px;margin:0;font-size:11.5px;color:var(--wt-fg3);min-width:0}
.wt-field>input,.wt-field>select{width:100%}
.wt-panel input[type=text],.wt-panel select{font:inherit;font-size:12.5px;color:var(--wt-fg);background:var(--wt-bg);border:1px solid var(--wt-line-strong);border-radius:8px;padding:5px 9px;height:31px;outline:none;transition:border-color .15s,box-shadow .15s}
.wt-panel input[type=text]:focus,.wt-panel select:focus{border-color:var(--wt-brand);box-shadow:0 0 0 3px color-mix(in srgb,var(--wt-brand) 16%,transparent)}
.wt-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:31px;margin:0;padding:0 12px;border-radius:8px;border:1px solid var(--wt-line-strong);background:var(--wt-bg);color:var(--wt-fg);font:inherit;font-size:12px;font-weight:550;white-space:nowrap;cursor:pointer;transition:background .15s,border-color .15s,color .15s}
.wt-btn:hover:not(:disabled){background:var(--wt-bg2);border-color:var(--wt-fg3)}
.wt-btn:focus-visible{outline:2px solid var(--wt-brand);outline-offset:1px}
.wt-btn-primary{background:var(--wt-brand);border-color:var(--wt-brand);color:#fff}
.wt-btn-danger{color:var(--wt-bad);border-color:rgba(196,59,59,.42);background:rgba(196,59,59,.07)}
.wt-btn-quiet{border-style:dashed;color:var(--wt-fg2)}
.wt-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}
.wt-hint{font-size:11.5px;color:var(--wt-fg3);word-break:break-word}
.wt-empty{padding:14px;text-align:center;font-size:12px;color:var(--wt-fg3);border:1px dashed var(--wt-line-strong);border-radius:10px}
.wt-alert{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:8px 11px;border-radius:9px;border:1px solid var(--wt-line-strong);background:var(--wt-bg2);font-size:12px;color:var(--wt-fg2)}
.wt-alert.danger{border-color:rgba(196,59,59,.35);background:rgba(196,59,59,.08);color:var(--wt-bad)}
.wt-chip{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;border:1px solid var(--wt-line-strong);font-size:11px;line-height:1.6;color:var(--wt-fg2);background:rgba(127,127,127,.06);white-space:nowrap}
@media(max-width:760px){.wt-head{flex-direction:column;gap:8px;padding:13px 14px 11px}.wt-dots{max-width:100%;justify-content:flex-start}.wt-tabs{padding:0 8px;margin-top:7px}.wt-body{padding:11px 12px 20px}.wt-row{flex-direction:column;align-items:stretch}.wt-btn{height:30px;padding:0 10px}}
@media(prefers-reduced-motion:reduce){.wt-panel *{transition:none!important;animation:none!important}}`

    function Icon({ size = 20 }) {
      // The group declaration is the runtime's highest-priority source: a label
      // can change with the interface language, this attribute cannot.
      return h(
        'svg',
        {
          'data-vivy-group': 'tools',
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          'aria-hidden': true,
        },
        h('path', { d: 'M4 5h16v14H4z' }),
        h('path', { d: 'M8 9h8M8 13h5' }),
      )
    }

    function Panel() {
      const [tab, setTab] = useState('overview')
      const [status, setStatus] = useState('loading')
      const [error, setError] = useState('')
      const [stats, setStats] = useState(null)
      const timer = useRef(null)
      const load = useCallback(async () => {
        timer.current?.abort()
        const controller = new AbortController()
        timer.current = controller
        setError('')
        setStatus('loading')
        try {
          const r = await fetch('/dsh-world-tree/api/v1/maintenance', { signal: controller.signal })
          if (!r.ok) throw Error('知识库暂不可用 · ' + r.status)
          setStats(await r.json())
          setStatus('ready')
        } catch (e) {
          if (!controller.signal.aborted) {
            setError(e.message)
            setStatus('error')
          }
        }
      }, [])
      useEffect(() => {
        void load()
        return () => timer.current?.abort()
      }, [load])
      const tabs = [
        { id: 'overview', label: '知识库' },
        { id: 'settings', label: '维护概况' },
      ]
      const activeTab = tabs.some((item) => item.id === tab) ? tab : 'overview'
      const focusTab = (next) => {
        setTab(next)
        if (typeof document !== 'undefined') document.getElementById('wt-tab-' + next)?.focus()
      }
      const onTabKeyDown = (event, index) => {
        if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault()
          focusTab(tabs[event.key === 'Home' ? 0 : tabs.length - 1].id)
          return
        }
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
        if (!step) return
        event.preventDefault()
        focusTab(tabs[(index + step + tabs.length) % tabs.length].id)
      }
      const tone = status === 'loading' ? 'warn' : status === 'error' ? 'bad' : 'ok'
      const toneLabel = status === 'loading' ? '读取中' : status === 'error' ? '需要处理' : '已就绪'
      const overviewCard = h('iframe', {
        className: 'wt-frame',
        src: '/dsh-world-tree/',
        title: '世界树知识工作台',
      })
      const settingsCard = h(
        'section',
        { className: 'wt-card' },
        h(
          'h2',
          { className: 'wt-card-title' },
          '知识维护',
          h('button', { type: 'button', className: 'wt-btn', onClick: load }, '刷新'),
        ),
        error
          ? h('div', { role: 'alert', className: 'wt-alert danger' }, error)
          : !stats
            ? h('p', { className: 'wt-hint', 'aria-busy': true }, '正在读取…')
            : h(
                'div',
                null,
                h(
                  'p',
                  { className: 'wt-card-note' },
                  '草稿 ' +
                    stats.drafts.length +
                    ' · 归档 ' +
                    stats.archived.length +
                    ' · 链接问题 ' +
                    stats.issues.length,
                ),
                stats.issues.length
                  ? stats.issues.map((x, i) => h('p', { key: i }, x.id + ' · ' + x.issue))
                  : h('div', { className: 'wt-empty' }, '没有待处理的链接问题'),
              ),
      )
      const content = { overview: overviewCard, settings: settingsCard }
      return h(
        'main',
        { className: 'wt-panel' },
        h('style', null, CSS),
        h(
          'header',
          { className: 'wt-head' },
          h(
            'div',
            null,
            h('p', { className: 'wt-kicker' }, 'WORLD TREE'),
            h('h1', null, TITLE),
            h('p', { className: 'wt-sub' }, '管理共享文档、查找原文，复核并发布 Wiki。'),
          ),
          h(
            'div',
            { className: 'wt-dots' },
            h('span', { className: 'wt-dot ' + tone }, toneLabel),
            h('span', { className: 'wt-dot' }, PANEL_ID),
          ),
        ),
        h(
          'div',
          { className: 'wt-tabs', role: 'tablist', 'aria-label': TITLE + '视图' },
          ...tabs.map((item, index) =>
            h(
              'button',
              {
                key: item.id,
                id: 'wt-tab-' + item.id,
                type: 'button',
                role: 'tab',
                'aria-selected': activeTab === item.id,
                'aria-controls': 'wt-panel-' + item.id,
                tabIndex: activeTab === item.id ? 0 : -1,
                className: 'wt-tab' + (activeTab === item.id ? ' on' : ''),
                onClick: () => setTab(item.id),
                onKeyDown: (event) => onTabKeyDown(event, index),
              },
              item.label,
            ),
          ),
        ),
        h(
          'div',
          { className: 'wt-body' },
          ...tabs.map((item) =>
            h(
              'section',
              {
                key: item.id,
                id: 'wt-panel-' + item.id,
                role: 'tabpanel',
                'aria-labelledby': 'wt-tab-' + item.id,
                tabIndex: 0,
                hidden: activeTab !== item.id,
                className: 'wt-stack',
              },
              content[item.id],
            ),
          ),
        ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('main', () =>
          ctx.slots.register({ name: 'main', key: 'world-tree', inject: () => ({}) }, Panel),
        )
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: 'world-tree', order: 28, label: () => '世界树' },
            Icon,
          ),
        )
      },
    }
  },
})
