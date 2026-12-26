declare function createVaultUI(require: any): any
;(
  window as unknown as Window & { __ModuleLoader__: { load(definition: unknown): void } }
).__ModuleLoader__.load({
  id: 'dsh-world-tree',
  factory: (require) => {
    const React = require('react')
    const { createElement: h, useEffect, useRef, useState } = React
    const vault = createVaultUI(require)
    const TITLE = '世界树'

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
.wt-panel{container-type:inline-size}
/* spatial */
.wt-panel .wt-community{max-width:100%;width:100%;margin:6px 0}
.wt-network{width:100%;display:block;background:radial-gradient(var(--wt-line) .7px,transparent .8px) 0 0/16px 16px;border-radius:10px}
.wt-network g{cursor:pointer}.wt-network .wt-leaf{stroke:var(--wt-line-strong);fill:var(--wt-bg)}.wt-network .wt-hub{fill:var(--wt-brand)}.wt-network g:hover rect,.wt-network g:focus rect{stroke:var(--wt-brand);stroke-width:2}
.wt-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(205px,100%),1fr));gap:12px;margin:14px 0}
.wt-panel .wt-fields input{min-width:0;width:100%;color:var(--wt-fg);background:var(--wt-bg);border:1px solid var(--wt-line-strong);padding:7px 10px;font:inherit;border-radius:7px}
.wt-panel .wiki-panel{height:auto;overflow:visible;min-height:360px}.wt-panel .wiki-panel .dwiki-body{padding:0;overflow:visible}

.wt-panel .wt-dots{align-items:center}
.wt-panel a.wt-btn{text-decoration:none;color:var(--wt-fg2)}
.wt-grid{display:grid;grid-template-columns:minmax(204px,26%) minmax(0,1fr);gap:14px;align-items:start}
.wt-grid>*{min-width:0}
.wt-panel .wt-list{padding:10px;position:sticky;top:0;max-height:calc(100vh - 220px);overflow:auto}
.wt-panel .wt-list .wt-btn{padding:0 7px;height:27px}
.wt-panel .wt-list .wt-subhead{margin:0}
.wt-panel .wt-window{height: min(52vh,480px);overflow:auto;overflow-anchor:none}
.wt-panel .wt-window .wt-pick{height:48px;overflow:hidden;white-space:nowrap}
.wt-panel .wt-window .wt-pick>*{overflow:hidden;text-overflow:ellipsis}
@container(max-width:680px){.wt-panel .wt-list .wt-window{height:144px}}
.wt-panel .wt-list input[type=text]{width:100%;margin-bottom:10px}
.wt-panel .wt-pick{display:flex;align-items:center;gap:9px;border:0;background:none;color:var(--wt-fg);width:100%;padding:9px 10px;border-radius:8px;text-align:left;cursor:pointer;font:inherit;overflow-wrap:anywhere}
.wt-pick svg,.wt-btn svg{flex:none}
.wt-pick small{display:block;color:var(--wt-fg2);font-size:11.5px;margin-top:2px}
.wt-pick:hover{background:var(--wt-bg2)}
.wt-panel .wt-pick[aria-current=true]{background:color-mix(in srgb,var(--wt-brand) 10%,transparent);color:var(--wt-brand);font-weight:600}
.wt-panel .wt-subhead{color:var(--wt-fg2);font-size:12px;font-weight:550;margin:10px 4px 5px}
.wt-panel .wt-reader{padding:20px 24px;overflow-wrap:anywhere}
.wt-panel .wt-line{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:12px}
.wt-panel .wt-doc{font-size:14px;line-height:1.85;margin:18px 0 26px}
.wt-doc p,.wt-doc li{margin:5px 0}
.wt-panel .wt-doc h2,.wt-panel .wt-doc h3{margin:16px 0 8px;font-size:16px}
.wt-panel .wt-doc h1,.wt-panel .wt-reader>h2{font-size:20px;line-height:1.5}
.wt-panel pre,.wt-panel blockquote{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;margin:9px 0;padding:10px 13px;background:var(--wt-bg2);border-radius:6px}
.wt-panel blockquote{border-left:3px solid var(--wt-brand)}
.wt-doc table{display:block;overflow:auto;border-collapse:collapse}
.wt-doc td,.wt-doc th{border:1px solid var(--wt-line);padding:4px 8px}
.wt-panel .wt-links{border-top:1px solid var(--wt-line);padding-top:11px;margin-top:15px}
.wt-panel .wt-link{font:inherit;color:var(--wt-brand);cursor:pointer;border:0;background:none;padding:0 2px}
.wt-panel .wt-link:hover{text-decoration:underline}
.wt-panel textarea{width:100%;display:block;resize:vertical;min-height:260px;font:13px/1.7 monospace;background:var(--wt-bg);color:inherit;border:1px solid var(--wt-line-strong);border-radius:8px;padding:12px;margin:10px 0}
.wt-panel .wt-btn{gap:5px}
.wt-panel .wt-placeholder{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:260px;text-align:center;color:var(--wt-fg2)}
.wt-placeholder svg{color:var(--wt-brand)}
.wt-panel .wt-detail{margin:8px 0 14px;padding:12px;border-radius:8px;background:var(--wt-bg2);overflow-wrap:anywhere}
.wt-panel .wt-detail summary{cursor:pointer}
.wt-panel .wt-card{overflow-wrap:anywhere}
.wt-panel :is(button,a,textarea):focus-visible{outline:2px solid var(--wt-brand);outline-offset:1px}
@container(max-width:680px){.wt-grid{grid-template-columns:100%}.wt-panel .wt-list{position:static;max-height:205px}.wt-panel .wt-reader{padding:14px}.wt-head{flex-direction:column;gap:6px}.wt-panel .wt-dots{max-width:100%;justify-content:flex-start}.wt-panel select{max-width:180px}.wt-panel .wt-body{padding:10px}.wt-panel .wt-field{max-width:100%}}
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
.wt-panel .wt-card-note{margin:5px 0 10px;line-height:1.7}
.wt-panel .wt-focused{display:block;max-width:810px;margin:auto;width:100%}
.wt-panel .wt-list[hidden]{display:none}
.wt-panel .wt-search{position:relative;margin:0 0 12px}
.wt-panel .wt-search>svg{position:absolute;top:9px;left:9px;color:var(--wt-fg2)}
.wt-panel .wt-search input[type=text]{margin:0;width:100%;height:34px;padding:0 28px}
.wt-panel .wt-clear{position:absolute;right:2px;top:2px;width:28px;height:30px;border:0;background:transparent;color:var(--wt-fg2);font-size:19px;cursor:pointer}
.wt-panel .wt-list .wt-row,.wt-panel .wt-reader>.wt-line .wt-row{flex-direction:row;align-items:center;gap:5px}
.wt-panel .wt-list .wt-line{margin-bottom:6px}
.wt-panel .wt-list .wt-pick>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.wt-panel .wt-list .wt-pick small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wt-panel .wt-add{display:grid;gap:4px;margin:6px 0 12px}
.wt-panel .wt-add .wt-btn{justify-content:flex-start;border-color:transparent;background:var(--wt-bg2);height:32px}
.wt-panel summary{cursor:pointer;color:var(--wt-fg2);font-size:12.5px;padding:5px 0}
.wt-panel summary:focus-visible{outline:2px solid var(--wt-brand);outline-offset:2px}
.wt-panel summary:hover,.wt-panel summary:focus-visible{color:var(--wt-brand)}
.wt-panel .wt-tools{display:flex;gap:3px;flex-wrap:wrap;background:var(--wt-bg2);border-radius:10px;padding:4px;align-self:flex-start}
.wt-tools button{color:var(--wt-fg2);font:inherit;font-size:12px;padding:0 12px;height:31px;border:0;background:transparent;border-radius:7px;cursor:pointer}
.wt-tools button[aria-pressed=true]{color:var(--wt-brand);background:var(--wt-bg);font-weight:600;box-shadow:0 1px 3px var(--wt-line)}
.wt-panel .wt-group{padding:0 16px}
.wt-panel .wt-group>summary{padding:16px 0}
.wt-panel .wt-group>summary strong{color:var(--wt-fg);font-size:14px;margin:0 14px 0 4px}
.wt-panel .wt-group>summary span{font-size:12px}
.wt-panel .wt-group[open]{padding-bottom:16px}
.wt-panel .wt-group>.wt-card{padding:0;border:0;background:none;box-shadow:none}
.wt-panel .wt-name input,.wt-panel input[aria-label="目录绝对路径"]{width:100%;max-width:510px;min-width:0;flex:1}
.wt-panel .wt-welcome{padding:clamp(28px,6%,72px) clamp(16px,6%,70px);text-align:center}
.wt-welcome>svg,.wt-choice svg{color:var(--wt-brand)}
.wt-panel .wt-welcome h2{margin-top:10px;font-size:19px}
.wt-panel .wt-choices{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:26px auto 0;max-width:780px}
.wt-panel .wt-choice{font:inherit;text-align:left;color:var(--wt-fg);padding:18px;border-radius:12px;border:1px solid var(--wt-line);background:var(--wt-bg);cursor:pointer;display:grid;gap:6px;align-content:start}
.wt-panel .wt-choice svg{height:22px;width:22px;margin-bottom:6px}
.wt-panel .wt-choice small{font-size:12px;color:var(--wt-fg2)}
.wt-panel .wt-choice:hover,.wt-panel .wt-choice:focus-visible{background:color-mix(in srgb,var(--wt-brand) 5%,var(--wt-bg));border-color:var(--wt-brand)}
.wt-panel .wt-btn-primary:hover:not(:disabled){background:var(--wt-brand);filter:brightness(.92)}
.wt-panel .wt-links .wt-btn{max-width:100%;height:auto;min-height:31px;white-space:normal;overflow-wrap:anywhere}
@container(max-width:680px){.wt-panel .wt-choices{grid-template-columns:1fr;gap:8px;margin-top:16px}.wt-panel .wt-choice{grid-template-columns:26px 1fr;padding:12px;gap:2px 10px}.wt-choice svg{grid-row:span 2;align-self:center}.wt-panel .wt-group>summary span{display:block;margin:4px 0 0 18px}.wt-tools button{padding:0 7px}.wt-panel .wt-tab{padding-inline:9px}.wt-panel .wt-head{padding:12px}.wt-panel input[aria-label="目录绝对路径"]{flex:auto}}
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
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('path', {
          d: 'M8 16H6a4 4 0 0 1-1.3-7.8A7.4 7.4 0 0 1 19.3 8a4.1 4.1 0 0 1-1.1 8H16 M12 8v11m-4-8 4 4 4-4M8 21l4-2 4 2',
        }),
      )
    }

    const root = '/dsh-world-tree/api/v2/libraries'
    async function api(path, data?, signal?) {
      const res = await fetch(root + path, {
        signal,
        ...(data !== undefined
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data),
            }
          : {}),
      })
      const json = await res.json()
      if (!res.ok) throw Error(json.error || '读取失败 · ' + res.status)
      return json
    }
    function glyph(name) {
      const paths = {
        file: 'M6 3h8l5 5v13H6z M14 3v6h5 M9 13h7 M9 17h5',
        search: 'M18 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M16 16l5 5',
        folder: 'M3 6V4h7l2 3h9v13H3zM3 10h18',
        upload: 'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
        focus: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
        plus: 'M5 12h14M12 5v14',
        open: 'M13 4h7v7M20 4 10 14M9 5H4v15h15v-5',
        back: 'M10 6 4 12l6 6M4 12h16',
        refresh: 'M20 10a8 8 0 1 0 0 5M20 4v6h-6',
      }
      return h(
        'svg',
        {
          width: 15,
          height: 15,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('path', { d: paths[name] }),
      )
    }
    const card = (...children) => h('section', { className: 'wt-card' }, ...children)
    const note = (text) => h('p', { className: 'wt-card-note' }, text)
    const row = (...children) => h('div', { className: 'wt-row' }, ...children)
    const title = (text) => h('h2', { className: 'wt-card-title' }, text)
    const placeholder = (text, action = null) =>
      h('div', { className: 'wt-placeholder' }, h(Icon, { size: 38 }), text, action)
    const phases = {
      queued: '排队中',
      extracting: '提取中',
      resolving: '识别中',
      planning: '规划中',
      validating: '核验中',
      committing: '发布中',
      completed: '已完成',
      failed: '失败',
      blocked: '已阻止',
      no_change: '无需修改',
      preview: '待发布',
      cancelled: '已取消',
      interrupted: '已中断',
    }
    const running = (j) =>
      ['queued', 'extracting', 'resolving', 'planning', 'validating', 'committing'].includes(j.state)
    const levels = { off: '禁止访问', read: '仅读取', draft: '读取与草稿', auto: '自治发布与回滚' }
    const tabs = [
      { id: 'pages', label: '知识库' },

      { id: 'graph', label: '关系图谱' },
      { id: 'jobs', label: '整理任务' },
      { id: 'settings', label: '管理' },
    ]
    const tools = [
      { id: 'settings', label: '知识库设置' },
      { id: 'maintenance', label: '草稿与维护' },
      { id: 'activity', label: '变更历史' },
    ]
    function Decisions({ page, api, done }) {
      const ref = useRef(null)
      useEffect(() => {
        TreeDecisions.render(ref.current, page, api, done)
      }, [page])
      return h('div', { ref })
    }
    function Limits({ budget, busy, save, usage }) {
      const [saved, mark] = useState(false)
      const fields = [
        ['dailyTokens', '全库每日 Token', 100000000],
        ['tokens', '单任务 Token', 500000],
        ['calls', '调用次数', 100],
        ['pages', '页面上限', 100],
        ['seconds', '运行秒数', 1800],
        ['money', '金额上限（元）'],
        ['inputPrice', '输入单价（元 / 百万 Token）'],
        ['outputPrice', '输出单价（元 / 百万 Token）'],
      ] as const
      return card(
        title('编纂预算'),
        note(
          '今日已用 ' +
            usage.used +
            ' · 预留 ' +
            usage.held +
            ' · 剩余 ' +
            usage.remaining +
            ' Token（UTC 零点重置）',
        ),
        note('每日上限由全库共享，其余上限按任务计量。金额与单价可留空。'),
        h(
          'form',
          {
            onChange: () => mark(false),
            onSubmit: (e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              save(
                Object.fromEntries(
                  fields.map(([k]) => [k, form.get(k) === '' ? null : Number(form.get(k))]),
                ),
                () => mark(true),
              )
            },
          },
          h(
            'div',
            { className: 'wt-fields' },
            ...fields.map(([k, label, max]) =>
              h(
                'label',
                { key: k, className: 'wt-field' },
                label,
                h('input', {
                  name: k,
                  type: 'number',
                  step: max ? 1 : 'any',
                  min: max ? 1 : 0,
                  max,
                  required: !!max,
                  disabled: busy,
                  defaultValue: budget[k] ?? '',
                  placeholder: max ? '' : '可留空',
                }),
              ),
            ),
          ),
          row(
            h(
              'button',
              { type: 'submit', className: 'wt-btn wt-btn-primary', disabled: busy },
              '保存预算',
            ),
            saved && h('span', { role: 'status' }, '预算已保存'),
          ),
        ),
      )
    }
    function Backups({ rows, busy, backup, restore }) {
      const [key, choose] = useState(''),
        [name, setName] = useState('')
      return card(
        h(
          'div',
          { className: 'wt-line' },
          title('知识库备份'),
          h('button', { className: 'wt-btn', disabled: busy, onClick: backup }, '创建备份'),
        ),
        note(
          '备份包含当前知识库及版本记录。恢复会创建独立的新库，原库保持不变，Agent 需重新授权。本地 Markdown 目录和历史需单独备份。',
        ),
        !rows.length
          ? note('尚无备份')
          : h(
              React.Fragment,
              null,
              h(
                'label',
                { className: 'wt-field' },
                '选择备份',
                h(
                  'select',
                  { value: key || rows[0].id, onChange: (e) => choose(e.target.value) },
                  ...rows.map((b) =>
                    h('option', { key: b.id, value: b.id }, b.saved + ' UTC · ' + b.id.slice(0, 8)),
                  ),
                ),
              ),
              row(
                h(
                  'label',
                  { className: 'wt-field' },
                  '恢复后的库名',
                  h('input', {
                    type: 'text',
                    value: name,
                    placeholder: '新知识库名称',
                    onChange: (e) => setName(e.target.value),
                  }),
                ),
                h(
                  'button',
                  {
                    className: 'wt-btn',
                    disabled: busy || !name.trim(),
                    onClick: () => restore(key || rows[0].id, name.trim()),
                  },
                  '恢复为新库',
                ),
              ),
            ),
      )
    }
    function WindowRows({ rows, render }) {
      const [start, set] = useState(0)
      const first = Math.min(start, Math.max(0, rows.length - 18))
      const end = Math.min(first + 18, rows.length)
      return h(
        'div',
        {
          className: 'wt-window',
          onScroll: (e) => set(Math.max(0, Math.floor(e.currentTarget.scrollTop / 48) - 4)),
        },
        h('div', { style: { height: first * 48 } }),
        ...rows.slice(first, end).map(render),
        h('div', { style: { height: (rows.length - end) * 48 } }),
      )
    }
    function windowed(rows, render, key = 'rows') {
      return rows.length <= 120 ? rows.map(render) : [h(WindowRows, { key, rows, render })]
    }
    function Spatial({ pages, active, go }) {
      const host = useRef(null)
      const open = useRef(go)
      open.current = go
      // Parent renders recreate page arrays. Keep the camera until the visible graph changes.
      const graphKey = JSON.stringify(pages.map(({ id, title, edges }) => [id, title, edges]))
      useEffect(
        () => TreeSpace.mount(host.current, pages, active, (id) => open.current(id)),
        [graphKey, active],
      )
      return h('div', { className: 'wt-space', ref: host })
    }
    function Graph({ pages, go, initial }) {
      const [space, setSpace] = useState(TreeSpace.preferred)
      const mode = (value, label) =>
        h(
          'button',
          {
            className: 'wt-btn' + (space === value ? ' wt-btn-primary' : ''),
            'aria-pressed': space === value,
            onClick: () => {
              setSpace(value)
              TreeSpace.remember(value)
            },
          },
          label,
        )
      const [query, setQuery] = useState(''),
        [focus, choose] = useState(initial),
        [wide, toggle] = useState(false)
      const atlas: ReturnType<typeof Atlas.build> = React.useMemo(() => Atlas.build(pages), [pages])
      const [cluster, setCluster] = useState(''),
        [depth, setDepth] = useState(1),
        [direction, setDirection] = useState('both')
      const hits = pages.filter(
        (p) =>
          (!cluster || atlas.member(p.id) === cluster) &&
          (p.title + ' ' + p.id).toLowerCase().includes(query.trim().toLowerCase()),
      )
      if (!pages.length) return card(placeholder('暂无页面，建立页面链接后即可浏览关系。'))
      const center = hits.find((p) => p.id === focus) || hits[0]
      const paths = atlas.paths(center?.id, direction, depth)
      const neighbors = Array.from(paths.keys()).slice(1).map(atlas.page)
      const group = neighbors.slice(0, 16)
      const all = hits.slice(0, 40)
      if (center && !all.includes(center)) all[39] = center
      const columns = Math.min(4, Math.ceil(Math.sqrt(all.length)))
      const lines = Math.ceil(all.length / columns)
      const size = Math.max(350, lines * 84 + 60)
      const overview = all.map((p, i) => {
        if (all.length <= 10) {
          const angle = (i * 2 * Math.PI) / all.length - Math.PI / 2
          return {
            ...p,
            x: all.length === 1 ? 360 : 360 + 255 * Math.cos(angle),
            y: all.length === 1 ? size / 2 : size / 2 + 127 * Math.sin(angle),
          }
        }
        const row = Math.floor(i / columns)
        const count = Math.min(columns, all.length - row * columns)
        return {
          ...p,
          x: 360 + 165 * ((i % columns) - (count - 1) / 2) + (row % 2 ? 10 : -10),
          y: 65 + row * 84,
        }
      })
      const network = overview.map((p) =>
        p.edges
          .map((id) => overview.find((t) => t.id === id))
          .filter((t) => t && t.id !== p.id)
          .map((t) =>
            h('path', {
              key: JSON.stringify([p.id, t.id]),
              d:
                'M' +
                p.x +
                ' ' +
                p.y +
                ' Q' +
                ((p.x + t.x) / 2 + 30) +
                ' ' +
                ((p.y + t.y) / 2 - 42) +
                ' ' +
                t.x +
                ' ' +
                t.y,
              stroke:
                p.id === center?.id || t.id === center?.id ? 'var(--wt-brand)' : 'var(--wt-line-strong)',
              strokeWidth: 1.5,
              fill: 'none',
            }),
          ),
      )
      const points = group.map((p, i) => {
        const a = (i * 2 * Math.PI) / group.length - Math.PI / 2
        return { ...p, x: 360 + 248 * Math.cos(a), y: 210 + 159 * Math.sin(a) }
      })
      const node = (p, x, y, main = false) =>
        h(
          'g',
          {
            key: p.id,
            transform: 'translate(' + x + ' ' + y + ')',
            role: 'button',
            tabIndex: 0,
            'aria-label': '打开 ' + p.title,
            onClick: () => go(p.id),
            onKeyDown: (e) => {
              if (['Enter', ' '].includes(e.key)) {
                e.preventDefault()
                go(p.id)
              }
            },
          },
          h('title', null, p.title),
          h('rect', {
            x: -62,
            y: -15,
            width: 124,
            height: 30,
            rx: 9,
            className: main ? 'wt-hub' : 'wt-leaf',
          }),
          h(
            'text',
            { textAnchor: 'middle', y: 4, fill: main ? 'white' : 'var(--wt-fg)', fontSize: 13 },
            Array.from(p.title).length > 8 ? Array.from(p.title).slice(0, 7).join('') + '…' : p.title,
          ),
        )
      return h(
        'div',
        { className: 'wt-grid' },
        h(
          'aside',
          { className: 'wt-card wt-list' },
          h('input', {
            'aria-label': '查找图谱节点',
            type: 'text',
            value: query,
            onChange: (e) => setQuery(e.target.value),
            placeholder: '查找页面',
          }),
          h(
            'select',
            {
              'aria-label': '知识社区',
              className: 'wt-community',
              value: cluster,
              onChange: (e) => {
                setCluster(e.target.value)
                setQuery('')
                toggle(true)
              },
            },
            h('option', { value: '' }, '全部社区 · ' + atlas.groups.length),
            ...atlas.groups.map((g) => h('option', { key: g.id, value: g.id }, g.title)),
          ),
          ...windowed(hits, (p) =>
            h(
              'button',
              {
                className: 'wt-pick',
                key: p.id,
                'aria-current': p === center,
                onClick: () => choose(p.id),
              },
              glyph('file'),
              p.title,
            ),
          ),
        ),
        !center
          ? card(placeholder('没有匹配的页面'))
          : card(
              h(
                'div',
                { className: 'wt-line' },
                title(center.title),
                row(
                  h(
                    'button',
                    { className: 'wt-btn', onClick: () => toggle(!wide) },
                    wide ? '查看一跳关联' : '全库图谱',
                  ),
                  h('button', { className: 'wt-btn', onClick: () => go(center.id) }, '打开页面'),
                ),
              ),
              note(
                center.edges.length +
                  ' 个关联 · ' +
                  neighbors.filter((p) => p.edges.includes(center.id)).length +
                  ' 个反向引用' +
                  (!wide && neighbors.length > 16 ? ' · 图中显示前 16 个，列表显示全部' : ''),
              ),
              row(
                mode(true, '立体空间'),
                mode(false, '经典平面'),
                !wide &&
                  h(
                    'select',
                    {
                      'aria-label': '关系方向',
                      value: direction,
                      onChange: (e) => setDirection(e.target.value),
                    },
                    ...Object.entries({
                      both: '双向关联',
                      out: '引用',
                      in: '反向引用',
                      evidence: '依据',
                    }).map(([k, v]) => h('option', { key: k, value: k }, v)),
                  ),
                !wide &&
                  h(
                    'select',
                    {
                      'aria-label': '展开层数',
                      value: depth,
                      onChange: (e) => setDepth(+e.target.value),
                    },
                    ...[1, 2, 3].map((n) => h('option', { key: n, value: n }, n + ' 跳')),
                  ),
              ),
              !wide && note('已找到 ' + neighbors.length + ' 个关联页面'),
              wide &&
                note(
                  '当前显示 ' +
                    overview.length +
                    ' / ' +
                    hits.length +
                    ' 页，最多 40 页，可搜索缩小范围。',
                ),
              space && (wide || neighbors.length)
                ? h(Spatial, { pages: wide ? all : [center, ...group], active: center.id, go })
                : wide
                  ? h(
                      React.Fragment,
                      null,

                      h(
                        'svg',
                        { className: 'wt-network', viewBox: '0 0 720 ' + size, 'aria-label': '全库图谱' },
                        ...network.flat(),
                        ...overview.map((p) => node(p, p.x, p.y, p.id === center.id)),
                      ),
                    )
                  : !neighbors.length
                    ? placeholder('暂无关联，在正文中输入 [[页面名称]] 建立链接。')
                    : h(
                        'svg',
                        {
                          className: 'wt-network',
                          viewBox: '0 0 720 420',
                          'aria-label': '当前页面与相邻页面',
                        },
                        ...points.map((p) =>
                          h('line', {
                            key: 'edge-' + p.id,
                            x1: points.find((v) => v.id === paths.get(p.id).at(-2))?.x ?? 360,
                            y1: points.find((v) => v.id === paths.get(p.id).at(-2))?.y ?? 210,
                            x2: p.x,
                            y2: p.y,
                            stroke: 'var(--wt-line-strong)',
                            strokeWidth: 1.5,
                          }),
                        ),
                        ...points.map((p) => node(p, p.x, p.y)),
                        node(center, 360, 210, true),
                      ),
              ...windowed(neighbors, (p) =>
                h(
                  'button',
                  {
                    key: p.id,
                    className: 'wt-pick',
                    onClick: () => {
                      setQuery('')
                      setCluster('')
                      choose(p.id)
                    },
                  },
                  h(
                    'span',
                    { className: 'wt-chip' },
                    paths.get(p.id)?.length > 2
                      ? paths
                          .get(p.id)
                          .map((k) => atlas.page(k).title)
                          .join(direction === 'in' ? ' ← ' : direction === 'both' ? ' — ' : ' → ')
                      : center.evidenceEdges?.includes(p.id)
                        ? '依据'
                        : p.evidenceEdges?.includes(center.id)
                          ? '支撑'
                          : center.edges.includes(p.id)
                            ? p.edges.includes(center.id)
                              ? '双向'
                              : '引用'
                            : '被引用',
                  ),
                  p.title,
                ),
              ),
              !!center.missing.length && note('待补全 · ' + center.missing.join('、')),
            ),
      )
    }
    function Panel() {
      const [lib, setLib] = useState('default')
      const [libs, setLibs] = useState([])
      return h(Workspace, { key: lib, lib, libs, setLib, setLibs })
    }
    function Workspace({ lib, libs, setLib, setLibs }) {
      const [tab, setTab] = useState('pages'),
        [q, query] = useState(''),
        [filter, search] = useState(''),
        [id, select] = useState(''),
        [doc, show] = useState(null),
        [data, update] = useState(null),
        [error, warn] = useState(''),
        [loading, load] = useState(true),
        [busy, lock] = useState(false),
        [edit, write] = useState(null),
        [detail, inspect] = useState(null),
        [revision, bump] = useState(0),
        [actor, scope] = useState(''),
        [mode, level] = useState('read'),
        [name, rename] = useState('')
      const [focusMode, focusRead] = useState(false)
      const [notice, tell] = useState('')
      const scroll = useRef(null)
      const searchBox = useRef(null)
      const known = useRef(new Map<string, string>())
      const pageName = (id) => known.current.get(id) || (/^md-[a-f0-9-]{36}$/.test(id) ? '本地文档' : id)
      useEffect(() => {
        if (!notice) return
        const timer = setTimeout(() => tell(''), 2600)
        return () => clearTimeout(timer)
      }, [notice])
      useEffect(() => {
        if (scroll.current) scroll.current.scrollTop = 0
      }, [tab, id, filter, edit?.id !== undefined])
      useEffect(() => {
        if (!focusMode) return
        const escape = (e) => {
          if (e.key === 'Escape') focusRead(false)
        }
        window.addEventListener('keydown', escape)
        return () => window.removeEventListener('keydown', escape)
      }, [focusMode])
      const target = vault.useWikiNavigation(setTab, tab)
      const base = '/' + encodeURIComponent(lib) + '/'
      const get = (route, signal?) => api(base + route, undefined, signal)
      const post = (route, body) => api(base + route, body)
      const refresh = () => bump((n) => n + 1)
      const seq = useRef(0)
      const discard = () => !edit || confirm('放弃尚未保存的编辑？')
      useEffect(() => {
        if (!edit) return
        const guard = (e) => {
          e.preventDefault()
          e.returnValue = ''
        }
        window.addEventListener('beforeunload', guard)
        return () => window.removeEventListener('beforeunload', guard)
      }, [!!edit])
      useEffect(() => {
        const timeout = setTimeout(() => search(q.trim()), 200)
        return () => clearTimeout(timeout)
      }, [q])
      useEffect(() => {
        const c = new AbortController(),
          s = c.signal
        let timer
        load(true)
        warn('')
        async function fetchTab() {
          if (tab === 'wiki') return
          const route = {
            graph: 'pages',
            pages: 'pages?q=' + encodeURIComponent(filter),
            jobs: 'jobs',
            activity: 'operations',
            maintenance: 'maintenance',
            settings: 'settings',
          }[tab]
          const [all, result, audit, work] = await Promise.all([
            api('', undefined, s),
            get(route, s),
            tab === 'jobs' ? get('settings', s) : null,
            tab === 'jobs' ? get('tickets', s) : null,
          ])
          if (!s.aborted)
            setNotices(
              audit?.events?.filter((e) => ['navigation', 'topic-skipped'].includes(e.action)) ?? [],
            )
          if (s.aborted) return
          setWork(work)
          setLibs(all)
          if (result.pages && !filter)
            known.current = new Map(result.pages.map((p) => [p.id, p.title || p.path || p.id]))
          else if (result.pages)
            for (const p of result.pages) known.current.set(p.id, p.title || p.path || p.id)
          update(result)
          if (tab === 'pages') {
            const target = id || result.pages[0]?.id
            const p = target
              ? await get('page?id=' + encodeURIComponent(target) + (id ? '' : '&passive=1'), s)
              : null
            if (!s.aborted) show(p)
          }
          if (tab === 'jobs' && result.some(running)) timer = setTimeout(refresh, 2400)
          else if (tab === 'jobs' && work?.items?.length) timer = setTimeout(refresh, 12000)
        }
        fetchTab()
          .catch((e) => {
            if (!s.aborted) warn(e.message)
          })
          .finally(() => {
            if (!s.aborted) load(false)
          })
        return () => {
          c.abort()
          clearTimeout(timer)
          seq.current++
        }
      }, [tab, id, filter, revision])
      function navigate(next, target = '') {
        if (busy || !discard()) return
        if (next !== tab) focusRead(false)
        toggleAdd(false)
        write(null)
        inspect(null)
        warn('')
        if (next !== tab) update(null)
        if (next === 'pages') {
          select(target)
          show(null)
          if (target && target !== id && !data?.pages?.some((p) => p.id === target)) {
            query('')
            search('')
          }
        }
        setTab(next)
        refresh()
      }
      const go = (target) => navigate('pages', target)
      async function act(fn) {
        if (busy) return
        lock(true)
        warn('')
        const stamp = seq.current
        try {
          await fn()
        } catch (e) {
          if (stamp === seq.current) warn(e.message)
        } finally {
          lock(false)
        }
      }
      const btn = (label, fn, primary = false, icon = '') =>
        h(
          'button',
          {
            type: 'button',
            className: 'wt-btn' + (primary ? ' wt-btn-primary' : ''),
            disabled: busy,
            onClick: () => act(fn),
          },
          icon && glyph(icon),
          label,
        )
      const pick = (key, label, sub, fn, selected = false) =>
        h(
          'button',
          {
            type: 'button',
            key,
            className: 'wt-pick',
            'aria-current': selected,
            disabled: busy,
            onClick: () => act(fn),
          },
          glyph('file'),
          h('span', null, label, sub && h('small', null, sub)),
        )
      const input = (label, value, set, placeholder = '') =>
        h('input', {
          type: 'text',
          'aria-label': label,
          value,
          disabled: busy,
          placeholder: placeholder || label,
          onChange: (e) => set(e.target.value),
        })
      const routeDetail = async (route, key) => inspect({ key, value: await get(route) })
      const change = async (route, body) => {
        await post(route, body)
        inspect(null)
        refresh()
      }
      const transition = (action, p) => change('transition', { action, id: p.id, version: p.version })
      const file = useRef(null)
      function importFile(e) {
        const f = e.target.files[0]
        e.target.value = ''
        if (!f || edit) return
        act(async () => {
          if (f.size > 262144) throw Error('文件超过 256 KiB')
          const raw = await f.text()
          if (!raw.trim()) throw Error('文件内容为空')
          write({ id: f.name.replace(/\.(md|markdown)$/i, ''), version: 0, body: raw, raw })
        })
      }
      async function stage() {
        const d = await post('drafts', { ...edit, id: edit.id.trim() })
        write(null)
        update(null)
        setTab('maintenance')
        inspect({ key: 'draft', value: { ...d, body: edit.body } })
      }
      const startEdit = (p) => {
        warn('')
        inspect(null)
        write({
          mountId: p?.mountId,
          id: p?.id ?? '',
          version: p?.version ?? 0,
          body: p?.manual ?? p?.body ?? '',
        })
      }
      const save = async () => {
        const item = { ...edit, id: edit.id.trim() }
        if (!item.id || !item.body.trim()) throw Error('请填写页面标识和正文')
        if (item.mountId) await post('markdown', { ...item, action: 'write', reason: '工作台编辑' })
        else await post('pages', item)
        write(null)
        tell(item.mountId ? '已保存到原文件' : '页面已保存')
        select(item.id)
        query('')
        search('')
        refresh()
      }
      const compile = async (p) => {
        await post('compile', {
          sources: [{ pageId: p.id, revision: p.version }],
          mode: 'preview',
          reason: '依据资料整理知识',
          idempotencyKey: crypto.randomUUID(),
        })
        setTab('jobs')
        update(null)
        inspect(null)
      }

      function markdown(p) {
        // Rebuild only inert formatting tags, never transplant document nodes into DSH.
        const tpl = document.createElement('template')
        tpl.innerHTML = p.html
        function render(n) {
          if (n.nodeType === 3)
            return n.textContent.split(/(\[\[[^\]]+\]\])/g).map((s, i) => {
              if (!s.startsWith('[[')) return s
              const [name, label] = s.slice(2, -2).split('|')
              const to = p.targets?.[name.split('#')[0].replace(/\.md$/i, '')]
              return typeof to === 'string'
                ? h('button', { key: i, className: 'wt-link', onClick: () => go(to) }, label || name)
                : s
            })
          const tag = n.localName
          if (tag === 'img') return n.alt
          if (tag === 'pre' || tag === 'code') return h(tag, null, n.textContent)
          const children = Array.from(n.childNodes).map(render)
          if (tag === 'a') {
            const key = (n.getAttribute('href') ?? '').split('#')[0].replace(/\.md$/i, '')
            const target = p.targets?.[key]
            if (typeof target === 'string' && p.edges.includes(target))
              return h('button', { className: 'wt-link', onClick: () => go(target) }, ...children)
          }
          if (tag === 'a' && /^https?:\/\//i.test(n.getAttribute('href') || ''))
            return h(
              'a',
              { href: n.getAttribute('href'), target: '_blank', rel: 'noopener noreferrer' },
              ...children,
            )
          return h(
            /^(p|br|h[1-6]|hr|strong|em|s|ul|ol|li|blockquote|table|thead|th|td|tbody|tr)$/.test(tag)
              ? tag
              : 'span',
            null,
            ...children,
          )
        }
        return h(
          'article',
          { className: 'wt-doc' },
          ...Array.from(tpl.content.childNodes)
            .filter((n) => n.nodeName !== 'H1' || n.textContent !== p.title)
            .map(render),
        )
      }
      function reader(p) {
        async function actRevert(x) {
          await post('markdown', { action: 'revert', mountId: p.mountId, operationId: x.operationId })
          inspect(null)
          select('')
          refresh()
        }
        if (edit)
          return card(
            title(edit.raw ? '导入 Markdown 副本' : edit.version ? '编辑页面' : '新建页面'),
            note(
              edit.raw
                ? '原文件不会改变。存为草稿后，可在管理中确认发布。'
                : edit.mountId
                  ? '保存将直接写入本地原文件。'
                  : '输入 [[页面名称]] 可以链接其他笔记。',
            ),
            edit.version
              ? note(edit.id + ' · v' + edit.version + ' · 仅编辑人工正文')
              : h(
                  'div',
                  { className: 'wt-name' },
                  input('页面名称', edit.id, (id) => write({ ...edit, id }), '输入页面名称'),
                ),
            h('textarea', {
              'aria-label': 'Markdown 正文',
              onKeyDown: (e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                  e.preventDefault()
                  if (!e.repeat) act(edit.raw ? stage : save)
                }
              },
              placeholder: '用 Markdown 记录内容，输入 [[页面名称]] 建立关联',
              value: edit.body,
              disabled: busy,
              onChange: (e) => write({ ...edit, body: e.target.value }),
            }),
            row(
              !edit.raw && btn('保存版本', save, true),
              !edit.mountId && btn('存为草稿', stage, !!edit.raw),
              note(
                (edit.raw ? 'Ctrl / ⌘ + S 存为草稿' : 'Ctrl / ⌘ + S 保存') +
                  ' · ' +
                  edit.body.length +
                  ' 字符',
              ),
              btn('取消', () => {
                if (discard()) write(null)
              }),
            ),
          )
        if (!p)
          return filter
            ? card(placeholder('没有找到“' + filter + '”', btn('清除搜索', clearSearch)))
            : card(note('正在读取页面…'))
        const claims = p.meta?.claims ?? []
        const links = (label, items) =>
          items?.length
            ? h(
                'div',
                { className: 'wt-links' },
                note(label),
                row(...items.map((v) => btn(pageName(v), () => go(v)))),
              )
            : null
        return h(
          'section',
          { className: 'wt-card wt-reader', key: p.id },
          h(
            'div',
            { className: 'wt-line' },
            h('span', { className: 'wt-chip' }, (p.meta?.folder || '未分类') + ' · v' + p.version),
            row(
              btn(focusMode ? '显示目录' : '专注阅读', () => focusRead(!focusMode), false, 'focus'),
              p.access !== 'read' && btn('编辑', () => startEdit(p), true),
              (!p.path || p.access === 'write' || !claims.length) &&
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'wt-btn',
                    'aria-expanded': detail?.key === 'more',
                    onClick: () => inspect(detail?.key === 'more' ? null : { key: 'more' }),
                    disabled: busy,
                  },
                  '更多操作',
                ),
            ),
          ),
          detail?.key === 'more' &&
            h(
              'div',
              { className: 'wt-detail' },
              !claims.length &&
                note(
                  '整理知识会提取文中的规则和要点，生成可核对的预览。原文保持不变，可能消耗模型额度。',
                ),
              row(
                btn('汇集多篇原文', async () => {
                  const key = prompt(
                    '从多篇原文中查找哪个关键词？',
                    p.meta.kind === 'topic' ? p.id : filter || p.title,
                  )
                  if (!key) return
                  const id = p.meta.kind === 'topic' ? p.id : prompt('新主题页名称', key)
                  if (!id) return
                  const claims = await post('topic-preview', { query: key, id })
                  inspect({ key: 'topic', id, expected: p.meta.kind === 'topic' ? p.version : 0, claims })
                }),
                !claims.length && btn('整理知识', () => compile(p), true),
                !p.path && btn('导出 Markdown', () => exportNote(p)),
                p.access === 'write' &&
                  btn('文件历史', async () =>
                    inspect({
                      key: 'fileLog',
                      value: (await post('markdown', { action: 'history', mountId: p.mountId })).filter(
                        (x) => x.path === p.path,
                      ),
                    }),
                  ),
                btn('收起', () => inspect(null)),
              ),
            ),
          p.sourceStates?.length > 0 &&
            note(p.sourceStates.includes('detached') ? '部分来源已解绑' : '部分来源离线'),
          p.path && note(p.path + (p.access === 'write' ? ' · 可写' : ' · 只读')),
          detail?.key === 'fileLog' &&
            card(
              title('写回记录'),
              ...entries(detail.value, '尚无写回记录', (x) =>
                row(
                  note(x.at + ' · ' + x.actor + ' · ' + x.reason),
                  btn('回滚', () => confirm('撤回此次文件修改？') && actRevert(x)),
                ),
              ),
            ),
          detail?.key === 'export' &&
            card(
              title('选择输出目录'),
              ...detail.value.map((m) =>
                btn(m.root, async () => {
                  const path = prompt('新文件相对路径', p.title + '.md')
                  if (path)
                    await change('markdown', {
                      action: 'write',
                      version: 0,
                      path,
                      body: p.body,
                      exported: true,
                      reason: '导出库内页面',
                      mountId: m.id,
                    })
                }),
              ),
            ),
          detail?.key === 'topic' &&
            h(
              'div',
              { className: 'wt-detail' },
              title('主题预览 · ' + detail.id),
              note('按关键词抽取原句。发布后替换此主题的来源列表，保留手写正文。'),
              detail.expected > 0 && note('来源发生变化时，原裁决仅保留在历史中。'),
              ...(detail.expected > 0
                ? (p.meta.claims ?? [])
                    .filter(
                      (old) =>
                        !detail.claims.some(
                          (x) =>
                            x.ref.chunkId === old.ref.chunkId &&
                            x.ref.revision === old.ref.revision &&
                            x.ref.pageId === old.ref.pageId &&
                            x.quote === old.quote,
                        ),
                    )
                    .map((old) => note('将移除 · ' + pageName(old.ref.pageId) + ' · ' + old.quote))
                : []),
              ...detail.claims.map((x, i) =>
                row(
                  note(
                    (detail.expected > 0 &&
                    (p.meta.claims ?? []).some(
                      (old) =>
                        x.ref.chunkId === old.ref.chunkId &&
                        x.ref.revision === old.ref.revision &&
                        x.ref.pageId === old.ref.pageId &&
                        x.quote === old.quote,
                    )
                      ? '保留'
                      : '新增') +
                      ' · ' +
                      pageName(x.ref.pageId) +
                      (x.identity ? ' · 同名 ' + x.identity : '') +
                      ' v' +
                      x.ref.revision +
                      ' · ' +
                      x.quote,
                  ),
                  btn('移除', () =>
                    inspect({ ...detail, claims: detail.claims.filter((_, j) => i !== j) }),
                  ),
                ),
              ),
              !detail.claims.length
                ? note('没有可发布的原句')
                : btn(
                    '发布主题',
                    async () => {
                      const confirmIds = detail.claims.filter((x) => x.identity).map((x) => x.ref.pageId)
                      if (
                        confirmIds.length > 1 &&
                        !confirm('这些同名来源确实属于同一主题吗？请核对后再合并。')
                      )
                        return
                      await post('topic', {
                        id: detail.id,
                        confirmIds,
                        expected: detail.expected,
                        claims: detail.claims,
                        reason: '工作台主题编纂',
                        idempotencyKey: crypto.randomUUID(),
                      })
                      go(detail.id)
                    },
                    true,
                  ),
            ),
          h('h2', null, p.title || p.id),
          p.timeline &&
            h(Decisions, {
              page: p,
              api: (route, params, body) =>
                body ? post(route, body) : get(route + '?' + new URLSearchParams(params)),
              done: refresh,
            }),
          markdown(p),
          p.stale > 0 && note(p.stale + ' 条来源已失效，相关条款已隐藏'),
          claims.length > 0 &&
            h(
              'details',
              { className: 'wt-links' },
              h('summary', null, '来源依据 · ' + claims.length + ' 条'),
              ...claims.map((c, i) =>
                pick(
                  i,
                  pageName(c.ref.pageId) + ' · v' + c.ref.revision + ' · 第 ' + c.ref.chunkId + ' 段',
                  c.quote,
                  async () =>
                    inspect({ key: 'source', value: await post('resolve', { ref: c.ref }), ref: c.ref }),
                ),
              ),
            ),
          detail?.key === 'source' &&
            h(
              'div',
              { className: 'wt-detail' },
              title('核验原文'),
              h('blockquote', null, detail.value.text ?? detail.value.body),
              row(
                btn('打开资料', () => go(detail.ref.pageId)),
                btn('收起', () => inspect(null)),
              ),
            ),
          links('关联页面', p.edges),
          links('反向引用', p.backlinks),
          !!p.missing?.length &&
            h('div', { className: 'wt-links' }, note('待补全链接 · ' + p.missing.join('、'))),
          h(
            'details',
            { className: 'wt-links' },
            h('summary', null, '版本历史'),
            ...p.history.map((v) =>
              pick(v.version, 'v' + v.version, v.saved, () =>
                routeDetail('page?id=' + encodeURIComponent(p.id) + '&version=' + v.version, 'version'),
              ),
            ),
            detail?.key === 'version' && h('pre', null, detail.value.body),
          ),
        )
      }
      function entries(items, empty, render) {
        return items.length ? items.map(render) : note(empty)
      }
      function tasks() {
        return card(
          title('整理任务'),
          work &&
            h(
              'details',
              { className: 'wt-fold' },
              h('summary', null, 'DIVA 工单 · ' + work.items.length),
              note(
                '每个主会话关联一张工作域工单，包含受托子会话。用量仅含关联期间 DSH 返回的会话回执，整理模型另计。重开后另起一轮。',
              ),
              row(
                btn('关联工单', async () => {
                  const ticket = prompt('工作域工单 ID（todo_…）')?.trim()
                  if (!ticket) return
                  const root = prompt('主会话 ID')?.trim()
                  if (root)
                    await change('tickets', { action: 'link', project: work.project, ticket, root })
                }),
                btn('同步状态', refresh),
              ),
              ...work.items.map((t) => {
                const update = (action, extra = {}) =>
                  change('tickets', {
                    action,
                    root: t.root,
                    ticket: t.ticket,
                    cycle: t.cycle,
                    project: work.project,
                    ...extra,
                  })
                return h(
                  'section',
                  { key: t.ticket },
                  title(
                    t.ticket +
                      ' · ' +
                      (t.offline
                        ? '暂不可用'
                        : { open: '待处理', doing: '进行中', done: '已完成', dismissed: '已取消' }[
                            t.status
                          ] || t.status),
                  ),
                  note('主会话 ' + t.root),
                  ...(t.cycles ?? []).map((c) =>
                    note(
                      '第 ' +
                        c.cycle +
                        ' 轮 · ' +
                        c.calls +
                        ' 次调用 · 输入 ' +
                        c.input +
                        ' / 输出 ' +
                        c.output +
                        ' Token · 编纂 ' +
                        (c.estimated ? '约 ' : '') +
                        c.compilation +
                        ' Token' +
                        (c.missing ? ' · 缺失 ' + c.missing + ' 份回执' : ''),
                    ),
                  ),
                  ...(t.pages ?? []).map((x) =>
                    h(
                      'div',
                      { key: x.id },
                      pick(x.id, x.title, x.reason + ' · v' + x.revision, () => go(x.id)),
                      x.feedback
                        ? note({ known: '已知', ignore: '已忽略', wrong: '已标记不相关' }[x.feedback])
                        : t.open &&
                            row(
                              ...Object.entries({
                                known: '已知',
                                ignore: '本轮忽略',
                                wrong: '不相关',
                              }).map(([value, label]) =>
                                btn(label, () =>
                                  update('feedback', { id: x.id, revision: x.revision, value }),
                                ),
                              ),
                            ),
                    ),
                  ),
                  btn('解除关联', () => update('unlink')),
                )
              }),
            ),
          notices.length > 0 &&
            h(
              'details',
              { className: 'wt-fold' },
              h('summary', null, '最近的任务提示与跳过记录 · ' + notices.length),
              ...notices.map((e) => {
                let label = '未发布 · ' + e.detail
                if (e.action === 'navigation') {
                  try {
                    const r = JSON.parse(e.detail)
                    label =
                      r.candidates + ' 条线索 · 间接 ' + r.related + ' 条 · 提示 ' + r.bytes + ' 字节'
                  } catch {
                    label = '导航提示'
                  }
                }
                return note(e.saved + ' · ' + e.actor + ' · ' + label)
              }),
            ),
          note('预览不会修改原文。打开任务可检查依据和发布结果。'),
          ...(!data.length
            ? [
                placeholder(
                  '在资料页的「更多操作」中选择「整理知识」',
                  btn('浏览知识库', () => go('')),
                ),
              ]
            : data.map((j) => {
                const action = (a) => change('job', { id: j.id, action: a })
                return h(
                  'div',
                  { key: j.id, className: 'wt-links' },
                  pick(
                    j.id,
                    j.sources.map((s) => pageName(s.pageId)).join('、') +
                      ' · ' +
                      (phases[j.state] || j.state),
                    (j.input + j.output).toLocaleString() +
                      ' Token · ' +
                      (j.elapsed / 1000).toFixed(1) +
                      ' 秒 · ' +
                      (detail?.key === j.id ? '收起详情' : '查看详情'),
                    () => (detail?.key === j.id ? inspect(null) : routeDetail('job?id=' + j.id, j.id)),
                  ),
                  j.error && note(j.error),

                  detail?.key === j.id &&
                    h(
                      'div',
                      { className: 'wt-detail' },
                      note(
                        j.actor +
                          ' · 尝试 ' +
                          j.attempts +
                          ' 次 · ' +
                          j.calls +
                          ' 次模型调用 · 输入 ' +
                          j.input +
                          ' / 输出 ' +
                          j.output +
                          ' Token',
                      ),
                      ...detail.value.plan.map((p) =>
                        h(
                          'section',
                          { key: p.id },
                          title((p.op === 'create' ? '新建' : '更新') + ' · ' + p.id),
                          ...p.items.map((i) => h('blockquote', null, i.quote + ' · ' + i.ref.pageId)),
                        ),
                      ),
                      row(
                        j.state === 'preview' && btn('发布计划', () => action('publish'), true),
                        ['blocked', 'failed', 'interrupted'].includes(j.state) &&
                          btn('继续任务', () => action('resume')),
                        (running(j) || j.state === 'preview') && btn('取消任务', () => action('cancel')),
                        j.operationId &&
                          btn('查看变更', async () => {
                            const value = await get('detail?id=' + j.operationId)
                            setTab('activity')
                            update(null)
                            inspect({ key: j.operationId, value })
                          }),
                        btn('收起', () => inspect(null)),
                      ),
                    ),
                )
              })),
        )
      }
      function activity() {
        return card(
          title('变更历史'),
          ...data.map((op) =>
            h(
              'div',
              { key: op.operationId },
              pick(
                op.operationId,
                op.reason,
                op.saved + ' UTC · ' + op.actor + ' · ' + op.items.length + ' 页',
                () => routeDetail('detail?id=' + op.operationId, op.operationId),
              ),
              detail?.key === op.operationId &&
                h(
                  'div',
                  { className: 'wt-detail' },
                  note(op.operationId),
                  op.project && note('项目授权 ' + op.project + ' · 主会话 ' + op.rootAgent),
                  op.reverts && note('撤销自 ' + op.reverts),
                  ...detail.value.items.map((i) =>
                    h(
                      'section',
                      { key: i.id },
                      title(i.id + ' · v' + i.before + ' → v' + i.after),
                      h(
                        'details',
                        null,
                        h('summary', null, '对比修订'),
                        note('变更前'),
                        h('pre', null, i.base?.body ?? '尚未创建'),
                        note('变更后'),
                        h('pre', null, i.written?.archived ? '已归档' : i.written?.body),
                      ),
                    ),
                  ),
                  ...op.evidence.map((r, i) =>
                    pick(i, '核验依据 · ' + r.pageId, 'v' + r.revision, async () =>
                      inspect({ ...detail, source: await post('resolve', { ref: r, historical: true }) }),
                    ),
                  ),
                  detail.source && h('blockquote', null, detail.source.text ?? detail.source.body),
                  row(
                    btn('撤销整批', async () => {
                      if (confirm('撤销「' + op.reason + '」涉及的全部变更？'))
                        await change('revert', {
                          operationId: op.operationId,
                          idempotencyKey: crypto.randomUUID(),
                          reason: '撤销 · ' + op.reason,
                        })
                    }),
                    btn('收起', () => inspect(null)),
                  ),
                ),
            ),
          ),
          !data.length && placeholder('尚无变更记录'),
        )
      }
      function maintain() {
        return h(
          React.Fragment,
          null,
          card(
            title('待发布草稿'),
            entries(data.drafts, '暂无草稿', (d) =>
              pick(d.token, d.id, d.current !== d.base ? '需合并' : d.saved, async () =>
                inspect({
                  key: 'draft',
                  value: { ...(await get('draft?token=' + encodeURIComponent(d.token))), token: d.token },
                }),
              ),
            ),
            detail?.key === 'draft' &&
              h(
                'div',
                { className: 'wt-detail' },
                h('pre', null, detail.value.body),
                btn(
                  '发布草稿',
                  () => change('transition', { action: 'publish', token: detail.value.token }),
                  true,
                ),
              ),
          ),
          card(
            title('链接检查'),
            entries(data.issues, '暂无待处理问题', (d, i) => pick(i, d.id, d.issue, () => go(d.id))),
          ),
          card(
            title('归档'),
            entries(data.archived, '暂无归档', (d) =>
              pick(d.id, d.id, '恢复页面', () => {
                if (confirm('恢复「' + d.id + '」？')) return transition('unarchive', d)
              }),
            ),
          ),
        )
      }
      const [fileQuery, setFileQuery] = useState('')
      const [relations, setRelations] = useState(null)
      const [work, setWork] = useState(null)
      const [notices, setNotices] = useState([])
      const [semantic, setSemantic] = useState(false)
      const [concepts, setConcepts] = useState('')
      const [projectRoot, setProjectRoot] = useState('')
      const [folder, setFolder] = useState('')
      function directories() {
        return card(
          title('连接本地文件夹'),
          note(
            '连接后会自动同步 Markdown 文件。默认只读，打开资料时按需整理。已授权的 Agent 也可检索原文，请只连接可信文件夹。',
          ),
          row(
            input('目录绝对路径', folder, setFolder, '输入文件夹完整路径，如 D:\\Notes'),
            btn(
              '连接文件夹',
              async () => {
                if (!folder.trim()) throw Error('请先输入要连接的文件夹路径')
                await change('mounts', { action: 'bind', root: folder.trim() })
                setFolder('')
                tell('已连接文件夹')
              },
              true,
            ),
            data.mounts?.some((m) => m.state === 'active') &&
              btn('立即同步', () => change('mounts', { action: 'sync' })),
          ),
          ...(data.mounts ?? []).map((m) => {
            const updateMount = (action, extra = {}) => change('mounts', { id: m.id, action, ...extra })
            const active = m.state === 'active'
            return h(
              'div',
              { key: m.id, className: 'wt-links' },
              h('strong', null, m.root),
              note(
                { active: '已连接', offline: '离线', detached: '已解绑 · 保留知识', revoked: '已撤权' }[
                  m.state
                ] +
                  ' · ' +
                  m.count +
                  ' 篇' +
                  (active
                    ? ' · ' +
                      (m.access === 'write' ? '可写' : '只读') +
                      ' · ' +
                      { auto: '自动整理', manual: '手动整理', demand: '按需整理' }[m.strategy]
                    : ''),
              ),
              h(
                'details',
                { className: 'wt-fold' },
                h('summary', null, '管理连接'),
                row(
                  active &&
                    btn(m.access === 'write' ? '改为只读' : '允许写回', () => {
                      if (
                        m.access === 'read' &&
                        !confirm(
                          '允许当前库中拥有自治权限的 Agent 修改、创建和删除本目录内的 Markdown 文件？',
                        )
                      )
                        return
                      return updateMount('policy', {
                        strategy: m.strategy,
                        access: m.access === 'write' ? 'read' : 'write',
                      })
                    }),
                  active &&
                    h(
                      'select',
                      {
                        'aria-label': '编纂策略',
                        disabled: busy,
                        value: m.strategy,
                        onChange: (e) => {
                          const strategy = e.target.value
                          if (
                            strategy !== 'auto' ||
                            confirm(
                              '开始用本机模型编纂目录内的现有和新增文档？受单任务和全库每日预算限制。',
                            )
                          )
                            act(() => updateMount('policy', { strategy, access: m.access }))
                        },
                      },
                      ...['demand', 'manual', 'auto'].map((v, i) =>
                        h('option', { value: v, key: v }, ['按需整理', '手动整理', '自动整理'][i]),
                      ),
                    ),
                  active &&
                    m.access === 'write' &&
                    btn('写回记录', async () =>
                      inspect({
                        key: 'directoryLog',
                        id: m.id,
                        value: await post('markdown', { mountId: m.id, action: 'history' }),
                      }),
                    ),
                  !active && btn('重新连接', () => updateMount('reconnect')),
                  (active || m.state === 'offline') &&
                    btn(
                      '解绑',
                      () => confirm('移除原文索引，保留已发布的知识？') && updateMount('detach'),
                    ),
                  m.state !== 'revoked' &&
                    btn('撤权', () => confirm('撤销访问并隔离相关知识？') && updateMount('revoke')),
                ),
              ),
              detail?.key === 'directoryLog' &&
                m.id === detail.id &&
                entries(detail.value, '尚无记录', (x) =>
                  row(
                    note(x.path + ' · ' + x.at + ' · ' + x.actor + ' · ' + x.reason),
                    btn(
                      '回滚',
                      () =>
                        confirm('撤回此次文件修改？') &&
                        change('markdown', {
                          action: 'revert',
                          mountId: m.id,
                          operationId: x.operationId,
                        }),
                    ),
                  ),
                ),
            )
          }),
        )
      }
      const [folded, fold] = useState(new Set())
      function tree(items) {
        const entries = (items) =>
          items.map((p) =>
            pick(
              p.id,
              p.title || p.id,
              p.reason === 'neighbor'
                ? '来自 ' + pageName(p.from)
                : filter && p.excerpt
                  ? (p.match ? p.match + ' · ' : '') + p.excerpt
                  : p.path || p.meta?.folder || '',
              () => go(p.id),
              doc?.id === p.id && !edit,
            ),
          )
        if (filter || !items.some((p) => p.path)) return windowed(items, (p) => entries([p])[0], filter)
        const groups = new Map<string, any[]>()
        for (const p of items) {
          const key = p.path ? p.mountId + ' / ' + p.meta.folder : '库内页面'
          if (!groups.has(key)) groups.set(key, [])
          groups.get(key).push(p)
        }
        if (items.length > 120) {
          const rows = []
          for (const [key, group] of groups) {
            rows.push({
              groupKey: key,
              label:
                (group[0].path ? group[0].meta.folder || group[0].mountId.slice(0, 6) : key) +
                ' (' +
                group.length +
                ')',
            })
            if (!folded.has(key)) rows.push(...group)
          }
          return windowed(rows, (p) =>
            p.groupKey
              ? h(
                  'button',
                  {
                    key: p.groupKey,
                    className: 'wt-pick',
                    'aria-expanded': !folded.has(p.groupKey),
                    onClick: () => {
                      const next = new Set(folded)
                      if (!next.delete(p.groupKey)) next.add(p.groupKey)
                      fold(next)
                    },
                  },
                  (folded.has(p.groupKey) ? '▸ ' : '▾ ') + p.label,
                )
              : entries([p])[0],
          )
        }
        return [...groups].map(([key, group]) =>
          h(
            'details',
            { key, open: true },
            h(
              'summary',
              null,
              (group[0].path
                ? 'Markdown · ' + (group[0].meta.folder || group[0].mountId.slice(0, 6))
                : key) +
                ' (' +
                group.length +
                ')',
            ),
            ...entries(group),
          ),
        )
      }
      async function exportNote(p) {
        const mounts = (await get('mounts')).filter((m) => m.state === 'active' && m.access === 'write')
        if (!mounts.length) throw Error('请先在「管理 → 知识库设置」中授权可写目录')
        inspect({ key: 'export', value: mounts })
      }
      function settings() {
        const group = (label, hint, ...children) =>
          h(
            'details',
            { className: 'wt-card wt-group' },
            h('summary', null, h('strong', null, label), h('span', null, hint)),
            ...children,
          )
        return h(
          React.Fragment,
          null,
          directories(),
          group(
            '知识库与模型',
            libs.find((x) => x.id === lib)?.name || lib,
            note(
              data.model
                ? '编纂模型 · ' + data.model + (data.managed ? '（本机按需启动）' : '')
                : '未配置编纂模型',
            ),
            row(
              input('新库名称', name, rename),
              btn(
                '新建知识库',
                async () => {
                  if (name.trim()) setLib((await api('', { name: name.trim() })).id)
                },
                false,
                'plus',
              ),
            ),
          ),
          data.projectCapable &&
            group(
              '项目授权',
              data.project
                ? data.project.online
                  ? '已绑定 · 主子 Agent 自治'
                  : '目录已变化 · 暂停访问'
                : '未绑定',
              note(
                '绑定后，项目根目录内受信任的主会话与委派 Agent 可直接读取本库、发布、裁决和回滚。绑定会清除原有会话授权。不会自动扫描源码或开放 Markdown 写权限。',
              ),
              data.project &&
                (data.project.code || data.project.git) &&
                h(
                  'details',
                  { className: 'wt-fold' },
                  h('summary', null, '查看项目关系'),
                  row(
                    input('项目文件名', fileQuery, setFileQuery, '例如 auth.ts'),
                    btn('查找依赖', async () =>
                      setRelations(await get('source-map?q=' + encodeURIComponent(fileQuery))),
                    ),
                  ),
                  relations &&
                    note(
                      relations.files +
                        ' 个文件 · ' +
                        relations.total +
                        ' 个依赖 · 跳过 ' +
                        relations.skipped +
                        ' 个文件' +
                        (relations.limited ? ' · 已达扫描上限' : ''),
                    ),
                  ...(relations?.links ?? []).map((x) =>
                    note(x.from + ' 第 ' + x.line + ' 行 → ' + x.to),
                  ),
                  ...(relations?.history ?? []).map((x) =>
                    note('共同变更线索 ' + x.commit.slice(0, 8) + ' · ' + x.paths.join('、')),
                  ),
                ),
              data.project
                ? row(
                    note(data.project.root),
                    ...[
                      ['code', '源码依赖'],
                      ['git', 'Git 历史'],
                    ].map(([kind, label]) =>
                      btn((data.project[kind] ? '关闭' : '启用') + label, async () => {
                        const enabled = !data.project[kind]
                        if (
                          enabled &&
                          !confirm(
                            kind === 'git'
                              ? '只读查看最近 50 个提交的共同变更路径，可能包含已删除文件名。'
                              : '允许受信任的项目 Agent 按需读取 JS/TS 文件，提取相对依赖和行号？',
                          )
                        )
                          return
                        setRelations(null)
                        await change('project', { action: 'sources', id: data.project.id, kind, enabled })
                      }),
                    ),
                    btn('撤销项目授权', async () => {
                      setRelations(null)
                      if (confirm('停止项目访问，保留知识并关闭本库 Agent 权限？'))
                        await change('project', { action: 'revoke', id: data.project.id })
                    }),
                  )
                : row(
                    input('项目根目录', projectRoot, setProjectRoot, '输入项目根目录绝对路径'),
                    btn(
                      '绑定项目',
                      async () => {
                        if (!projectRoot.trim()) throw Error('请填写项目路径')
                        if (confirm('将本库交给该项目的受信任 Agent 自主管理并清除原有授权？')) {
                          await change('project', { action: 'bind', root: projectRoot.trim() })
                          setProjectRoot('')
                        }
                      },
                      true,
                    ),
                  ),
            ),
          !data.project &&
            group(
              'Agent 访问权限',
              '默认' + levels[data.mode] + ' · ' + data.grants.length + ' 个单独授权',
              note('默认权限 · ' + levels[data.mode] + '。自治会话可以直接发布和撤销。'),
              ...data.grants.map((g) =>
                pick(g.actor, g.actor, levels[g.mode], () => {
                  scope(g.actor)
                  level(g.mode)
                }),
              ),
              row(
                input('私有会话 ID', actor, scope),
                h(
                  'select',
                  { 'aria-label': '访问级别', value: mode, onChange: (e) => level(e.target.value) },
                  ...Object.entries(levels).map(([k, v]) => h('option', { key: k, value: k }, v)),
                ),
                btn(
                  '保存授权',
                  async () => {
                    const id = actor.trim()
                    if (!id || id === '*') throw Error('请指定一个私有会话 ID')
                    if (confirm('将 ' + id + ' 权限设为「' + levels[mode] + '」？'))
                      await change('grant', { actor: id, mode })
                  },
                  true,
                ),
              ),
            ),
          group(
            '整理预算',
            '今天还可使用 ' + data.usage.remaining.toLocaleString() + ' Token',
            h(Limits, {
              budget: data.budget,
              usage: data.usage,
              busy,
              save: (payload, done) =>
                act(async () => {
                  if (
                    payload.money != null &&
                    (payload.inputPrice == null || payload.outputPrice == null)
                  )
                    throw Error('设置金额上限时请填写输入和输出单价')
                  await post('budget', payload)
                  done()
                  refresh()
                }),
            }),
          ),
          group(
            '备份与恢复',
            data.backups.length ? '已有 ' + data.backups.length + ' 份备份' : '尚未备份',
            h(Backups, {
              rows: data.backups,
              busy,
              backup: () => act(() => change('backup', {})),
              restore: (backup, name) =>
                act(async () => {
                  if (!confirm('将备份恢复为新库「' + name + '」并切换？')) return
                  const result = await api('', { name, backup })
                  setLib(result.id)
                }),
            }),
          ),
        )
      }
      const managing = tools.some((t) => t.id === tab)
      const activeTab = managing ? 'settings' : tab
      const status = error ? 'error' : loading ? 'loading' : 'ready'
      const [adding, toggleAdd] = useState(false)

      function clearSearch() {
        query('')
        search('')
        select('')
        inspect(null)
        searchBox.current?.focus()
      }
      function welcome() {
        const option = (icon, label, hint, fn) =>
          h(
            'button',
            { type: 'button', className: 'wt-choice', disabled: busy, onClick: () => act(fn) },
            glyph(icon),
            h('strong', null, label),
            h('small', null, hint),
          )
        return h(
          'section',
          { className: 'wt-card wt-welcome' },
          h(Icon, { size: 44 }),
          h('h2', null, '从哪里开始？'),
          note('写下第一篇笔记，或把已有的 Markdown 资料带进来。'),
          h(
            'div',
            { className: 'wt-choices' },
            option('plus', '新建笔记', '直接在知识库里写作', () => startEdit(null)),
            option('upload', '导入文件', '复制一篇 Markdown，原文件不变', () => file.current?.click()),
            option('folder', '连接文件夹', '跟随本地文件更新，默认只读', () => navigate('settings')),
          ),
        )
      }
      function display() {
        if (tab === 'wiki') return h(vault.WikiPanel, { target })
        if (tab === 'graph' && data) return h(Graph, { pages: data.pages, go, initial: doc?.id })
        if (data == null) return error ? null : card(note('正在读取知识库…'))
        if (tab === 'pages') {
          const empty = !filter && !q && !loading && !data.pages.length && !edit
          const focused = focusMode && !!doc && !edit
          return h(
            React.Fragment,
            null,
            h('input', {
              type: 'file',
              hidden: true,
              accept: '.md,.markdown',
              ref: file,
              onChange: importFile,
            }),
            empty
              ? welcome()
              : h(
                  'div',
                  { className: 'wt-grid' + (focused ? ' wt-focused' : '') },
                  h(
                    'aside',
                    { className: 'wt-card wt-list', hidden: focused },
                    h(
                      'div',
                      { className: 'wt-search' },
                      glyph('search'),
                      h('input', {
                        ref: searchBox,
                        type: 'text',
                        'aria-label': '搜索知识库',
                        placeholder: '搜索标题、正文或别名',
                        value: q,
                        disabled: busy,
                        onChange: (e) => {
                          query(e.target.value)
                          select('')
                          inspect(null)
                        },
                        onKeyDown: (e) => {
                          if (e.key === 'Escape' && q) {
                            e.stopPropagation()
                            clearSearch()
                          }
                        },
                      }),
                      q &&
                        h(
                          'button',
                          {
                            className: 'wt-clear',
                            type: 'button',
                            'aria-label': '清除搜索内容',
                            onClick: clearSearch,
                          },
                          '×',
                        ),
                    ),
                    !filter &&
                      !edit &&
                      data.pages.length > 0 &&
                      h(
                        'details',
                        { className: 'wt-fold' },
                        h('summary', null, '项目导览'),
                        ...['需复核', '近期裁决', '主题知识', '最近更新'].map((label, i) => {
                          const list = data.pages
                            .filter(
                              (p) =>
                                [
                                  p.stale,
                                  p.meta?.judgments?.length,
                                  p.meta?.kind === 'topic',
                                  p.meta?.recordedAt,
                                ][i],
                            )
                            .sort((a, b) =>
                              String(b.meta?.recordedAt || '').localeCompare(
                                String(a.meta?.recordedAt || ''),
                              ),
                            )
                          return list.length
                            ? h(
                                'div',
                                { key: label },
                                note(label + ' · ' + list.length),
                                ...list
                                  .slice(0, 5)
                                  .map((p) =>
                                    pick(
                                      p.id,
                                      p.title || p.id,
                                      p.meta?.recordedAt?.slice(0, 10) || '时间未知',
                                      () => go(p.id),
                                    ),
                                  ),
                              )
                            : null
                        }),
                        note('各列最多显示最近五项。历史页面的更新时间可能未知。'),
                      ),
                    filter &&
                      !edit &&
                      h(
                        'details',
                        { className: 'wt-fold', key: filter },
                        h('summary', null, '探索遗漏线索'),
                        note('沿反向引用和共同依据查找。共享引用不一定表示依赖。'),
                        input('补充同义词', concepts, setConcepts, '可选，用逗号分隔'),
                        h(
                          'label',
                          null,
                          h('input', {
                            type: 'checkbox',
                            checked: semantic,
                            onChange: (e) => setSemantic(e.target.checked),
                          }),
                          ' 扩展相近语境',
                        ),
                        btn('查找线索', async () =>
                          inspect({
                            key: 'explore',
                            value: await post('explore', {
                              task: filter,
                              semantic,
                              concepts: concepts.split(/[,，]/).filter(Boolean),
                              known: data.pages
                                .filter((p) => p.reason === 'direct')
                                .slice(0, 3)
                                .map((p) => p.id),
                            }),
                          }),
                        ),
                        detail?.key === 'explore' &&
                          note(
                            detail.value.items.length
                              ? '已选 ' +
                                  detail.value.items.length +
                                  ' 条 · ' +
                                  detail.value.bytes +
                                  ' 字节'
                              : '没有发现新的线索',
                          ),
                        detail?.key === 'explore' &&
                          detail.value.dismissed?.length > 0 &&
                          note('本次已收起 ' + detail.value.dismissed.length + ' 条，重新查找可恢复'),
                        ...(detail?.key === 'explore'
                          ? detail.value.items.map((x) =>
                              h(
                                'div',
                                { key: x.id },
                                pick(
                                  x.id,
                                  x.title,
                                  x.reason +
                                    ' · ' +
                                    (x.ruling ? x.ruling.scope + ' · ' + x.ruling.quote : x.excerpt),
                                  () => go(x.id),
                                ),
                                x.identity && note('同名资料 · ' + x.identity),
                                x.scopeRequired && note('多个适用范围，请打开主题核对'),
                                x.via.length > 0 && note([...x.via, x.id].map(pageName).join(' → ')),
                                row(
                                  ...['已知', '忽略'].map((action) =>
                                    btn(action, () =>
                                      inspect({
                                        ...detail,
                                        value: {
                                          ...detail.value,
                                          items: detail.value.items.filter((item) => item.id !== x.id),
                                          dismissed: [
                                            ...(detail.value.dismissed ?? []),
                                            { id: x.id, action },
                                          ],
                                        },
                                      }),
                                    ),
                                  ),
                                ),
                              ),
                            )
                          : []),
                      ),
                    h(
                      'div',
                      { className: 'wt-line' },
                      h(
                        'span',
                        { className: 'wt-subhead', 'aria-live': 'polite' },
                        (filter ? '结果' : '目录') + ' · ' + data.pages.length,
                      ),
                      !edit &&
                        row(
                          btn('新建', () => startEdit(null), true, 'plus'),
                          h(
                            'button',
                            {
                              className: 'wt-btn',
                              type: 'button',
                              'aria-expanded': adding,
                              onClick: () => toggleAdd(!adding),
                            },
                            '添加 ▾',
                          ),
                        ),
                    ),
                    adding &&
                      !edit &&
                      h(
                        'div',
                        { className: 'wt-add' },
                        btn(
                          '导入 Markdown 副本',
                          () => {
                            toggleAdd(false)
                            file.current?.click()
                          },
                          false,
                          'upload',
                        ),
                        btn(
                          '连接本地文件夹',
                          () => {
                            toggleAdd(false)
                            navigate('settings')
                          },
                          false,
                          'folder',
                        ),
                      ),
                    ...tree(data.pages),
                  ),
                  loading && !edit && !doc ? card(note('正在读取页面…')) : reader(doc),
                ),
          )
        }
        if (tab === 'jobs') return tasks()
        if (tab === 'activity') return activity()
        if (tab === 'maintenance') return maintain()
        return settings()
      }
      const focusTab = (next) => {
        if (next !== activeTab) navigate(next, next === 'pages' ? id : '')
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
            h(
              'p',
              { className: 'wt-sub' },
              tab === 'wiki'
                ? '旧 Wiki 兼容视图 · 请在「管理 → 知识库设置」中连接文件夹以启用统一检索。'
                : {
                    pages: '查找笔记、阅读原文，或将资料整理成知识页。',
                    graph: '选择一个页面，查看它引用了什么、又被谁引用。',
                    jobs: '查看整理进度，在发布前核对内容和来源。',
                  }[tab] || '管理本地文件夹、访问权限、草稿和历史记录。',
            ),
          ),
          h(
            'div',
            { className: 'wt-dots' },
            h('span', { className: 'wt-dot ' + tone, role: 'status' }, notice || toneLabel),
            h(
              'select',
              {
                'aria-label': '选择知识库',
                hidden: tab === 'wiki',
                value: lib,
                disabled: busy,
                onChange: (e) => {
                  if (discard()) setLib(e.target.value)
                },
              },
              ...libs.map((l) => h('option', { key: l.id, value: l.id }, l.name)),
            ),
            tab !== 'wiki' && btn('刷新', refresh, false, 'refresh'),
            h(
              'a',
              {
                className: 'wt-btn',
                href: '/dsh-world-tree/?library=' + encodeURIComponent(lib),
                target: '_blank',
                rel: 'noopener noreferrer',
              },
              glyph('open'),
              '独立工作台',
            ),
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
                onClick: () => {
                  if (item.id !== activeTab) navigate(item.id, item.id === 'pages' ? id : '')
                },
                onKeyDown: (event) => onTabKeyDown(event, index),
              },
              item.label,
            ),
          ),
        ),
        h(
          'div',
          { className: 'wt-body', ref: scroll, 'aria-busy': loading && tab !== 'wiki' },
          ...(tab === 'wiki' ? [...tabs, { id: 'wiki', label: '旧链接' }] : tabs).map((item) =>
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
              activeTab === item.id &&
                error &&
                h('div', { className: 'wt-alert danger', role: 'alert' }, error, btn('重试', refresh)),
              activeTab === item.id &&
                managing &&
                h(
                  'nav',
                  { className: 'wt-tools', 'aria-label': '管理分区' },
                  ...tools.map((t) =>
                    h(
                      'button',
                      {
                        type: 'button',
                        key: t.id,
                        'aria-pressed': t.id === tab,
                        disabled: busy,
                        onClick: () => navigate(t.id),
                      },
                      t.label,
                    ),
                  ),
                ),
              activeTab === item.id && display(),
            ),
          ),
        ),
      )
    }

    return {
      inject: ['slots', 'layout'],
      apply(ctx) {
        vault.installWikiNavigation(ctx, 'world-tree')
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
