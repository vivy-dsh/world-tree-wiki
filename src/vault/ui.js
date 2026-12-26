function createVaultUI(require) {
    const React = require('react')
    const { createElement: h, useCallback, useEffect, useMemo, useRef, useState } = React
    const API = '/dsh-wiki/api'

    async function request(path, body, signal) {
      const res = await fetch(`${API}${path}`, body === undefined ? { signal } : {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.ok === false) {
        const error = new Error([data.error, data.hint].filter(Boolean).join('：') || `HTTP ${res.status}`)
        error.code = data.code
        throw error
      }
      return data
    }
    const WIKI_CSS = `
      .wiki-panel{--dwiki-line:var(--dsw-alias-border-l2,rgba(127,127,127,.24));--dwiki-line-strong:var(--dsw-alias-border-l3,rgba(127,127,127,.4));--dwiki-brand:var(--dsw-alias-brand-primary,#2f6fed);--dwiki-brand-text:color-mix(in srgb,var(--dwiki-brand) 62%,var(--dwiki-fg));--dwiki-chart:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary,#2f6fed));--dwiki-ok:var(--dsw-alias-state-success-primary,#1a7f4b);--dwiki-warn:var(--dsw-alias-state-warn-primary,#a86a00);--dwiki-bad:var(--dsw-alias-state-error-primary,#c43b3b);--dwiki-ok-text:color-mix(in srgb,var(--dwiki-ok) 70%,var(--dwiki-fg));--dwiki-warn-text:color-mix(in srgb,var(--dwiki-warn) 70%,var(--dwiki-fg));--dwiki-bad-text:color-mix(in srgb,var(--dwiki-bad) 70%,var(--dwiki-fg));--dwiki-fg:var(--dsw-alias-label-primary,#1f2329);--dwiki-fg2:var(--dsw-alias-label-secondary,rgba(0,0,0,.64));--dwiki-fg3:var(--dsw-alias-label-tertiary,#81858c);--dwiki-bg:var(--dsw-alias-bg-base,#fff);--dwiki-bg1:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.04));--dwiki-bg2:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.08));height:100%;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;background:var(--dwiki-bg);color:var(--dwiki-fg);font:13.5px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}
      .wiki-panel *{box-sizing:border-box}
      .wiki-panel h1,.wiki-panel h2,.wiki-panel h3,.wiki-panel p{margin:0}
      .wiki-panel a{color:var(--dwiki-brand-text)}
      .dwiki-head{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding:15px 22px 13px;border-bottom:1px solid var(--dwiki-line);background:linear-gradient(135deg,color-mix(in srgb,var(--dwiki-brand) 10%,transparent),color-mix(in srgb,var(--dwiki-brand) 5%,transparent) 58%,transparent)}
      .dwiki-head-main{min-width:0}
      /* 11px body text, same AA rule as .dwiki-hint. It took fg3 raw, which measures 3.34 under the
         vivy-studio skin (#8a8176 on #f4efe6) — the skin overrides the host token, so a fix
         validated only against the default palette does not reach here. */
      .dwiki-kicker{margin:0 0 2px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:color-mix(in srgb,var(--dwiki-fg3) 10%,var(--dwiki-fg2))}
      .dwiki-head h1{font-size:19px;font-weight:660;letter-spacing:.01em}
      .dwiki-sub{margin-top:3px;font-size:12px;color:var(--dwiki-fg2);max-width:660px}
      .dwiki-head-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px 12px;padding-top:2px}
      .dwiki-dots{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px 12px;max-width:100%}
      .dwiki-dot{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--dwiki-fg2);white-space:nowrap}
      .dwiki-dot::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--dwiki-fg3);box-shadow:0 0 0 3px rgba(127,127,127,.12);flex:none}
      .dwiki-dot.ok::before{background:var(--dwiki-ok);box-shadow:0 0 0 3px rgba(26,127,75,.16)}
      .dwiki-dot.warn::before{background:var(--dwiki-warn);box-shadow:0 0 0 3px rgba(168,106,0,.16)}
      .dwiki-dot.bad::before{background:var(--dwiki-bad);box-shadow:0 0 0 3px rgba(196,59,59,.16)}
      .dwiki-chip{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;border:1px solid var(--dwiki-line-strong);font-size:11px;line-height:1.6;color:var(--dwiki-fg2);background:rgba(127,127,127,.06);white-space:nowrap}
      .dwiki-chip.ok{color:var(--dwiki-ok-text);border-color:rgba(26,127,75,.35);background:rgba(26,127,75,.1)}
      .dwiki-chip.warn{color:var(--dwiki-warn-text);border-color:rgba(168,106,0,.35);background:rgba(168,106,0,.1)}
      .dwiki-chip.bad{color:var(--dwiki-bad-text);border-color:rgba(196,59,59,.35);background:rgba(196,59,59,.1)}
      .dwiki-chip.info{color:var(--dwiki-brand-text);border-color:color-mix(in srgb,var(--dwiki-brand) 35%,transparent);background:color-mix(in srgb,var(--dwiki-brand) 10%,transparent)}
      .dwiki-alerts{flex:none;display:flex;flex-direction:column;gap:6px;padding:8px 22px 0}
      .dwiki-alerts:empty{display:none;padding:0}
      .dwiki-alert{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:8px 11px;border-radius:9px;border:1px solid var(--dwiki-line-strong);background:var(--dwiki-bg2);font-size:12px;color:var(--dwiki-fg2)}
      .dwiki-alert.block{flex-direction:column;align-items:stretch;gap:6px}
      .dwiki-alert.danger{border-color:rgba(196,59,59,.35);background:rgba(196,59,59,.08);color:var(--dwiki-bad-text)}
      .dwiki-alert.warn{border-color:rgba(168,106,0,.35);background:rgba(168,106,0,.08);color:var(--dwiki-warn-text)}
      .dwiki-tabs{flex:none;display:flex;gap:2px;padding:0 14px;margin-top:8px;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;border-bottom:1px solid var(--dwiki-line);background:var(--dwiki-bg1)}
      .dwiki-tabs::-webkit-scrollbar{display:none}
      .dwiki-tab{flex:none;appearance:none;background:none;border:0;border-bottom:2px solid transparent;border-radius:6px 6px 0 0;margin:0;padding:9px 12px 7px;font:inherit;font-size:12.5px;font-weight:500;color:var(--dwiki-fg2);cursor:pointer;transition:background .15s,color .15s,border-color .15s}
      .dwiki-tab:hover{background:rgba(127,127,127,.08);color:var(--dwiki-fg)}
      .dwiki-tab.on{color:var(--dwiki-brand-text);border-bottom-color:var(--dwiki-brand);font-weight:650}
      .dwiki-tab:focus-visible{outline:2px solid var(--dwiki-brand);outline-offset:-2px}
      .dwiki-body{flex:1;min-height:0;overflow:auto;padding:14px 20px 26px;scrollbar-gutter:stable}
      .dwiki-stack{display:flex;flex-direction:column;gap:13px;width:100%;max-width:1060px;margin:0 auto;outline:0}
      .dwiki-card{margin:0;padding:13px 15px 15px;border:1px solid var(--dwiki-line);border-radius:12px;background:var(--dwiki-bg1);box-shadow:0 1px 2px rgba(16,24,40,.04);min-width:0}
      .dwiki-card-title{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px;font-weight:660;margin-bottom:6px}
      .dwiki-card-actions{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
      .dwiki-card-body{display:flex;flex-direction:column;gap:8px;min-width:0}
      .dwiki-card-body>p{font-size:12px;color:var(--dwiki-fg2);word-break:break-word}
      .dwiki-card-body>.dwiki-btn,.dwiki-card-body>.dwiki-linkbtn{align-self:flex-start}
      .dwiki-card-body>h3{font-size:12.5px;font-weight:650;margin-top:4px}
      .dwiki-card-subtitle{margin:4px 0 0;font-size:12.5px;font-weight:650}
      .dwiki-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:9px 12px}
      .dwiki-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:9px 12px}
      .dwiki-metric{font-size:22px;font-weight:650;line-height:1.15;letter-spacing:-.01em;font-variant-numeric:tabular-nums;word-break:break-word}
      .dwiki-metric-label{display:block;margin-top:2px;font-size:11px;font-weight:400;letter-spacing:0;color:var(--dwiki-fg3)}
      .dwiki-field{display:flex;flex-direction:column;gap:4px;margin:0;font-size:11.5px;color:var(--dwiki-fg3);min-width:140px;flex:1 1 160px}
      .dwiki-field>span{font-size:11.5px;color:var(--dwiki-fg3)}
      .dwiki-field>input,.dwiki-field>select,.dwiki-field>textarea{width:100%}
      .dwiki-field>.dwiki-btn{align-self:flex-start}
      .dwiki-check{display:inline-flex;align-items:flex-start;gap:7px;margin:2px 0;font-size:12.5px;color:var(--dwiki-fg);cursor:pointer}
      .dwiki-check input{width:15px;height:15px;margin:2px 0 0;accent-color:var(--dwiki-brand);flex:none}
      .wiki-panel input[type=text],.wiki-panel input[type=number],.wiki-panel input[type=password],.wiki-panel input:not([type]),.wiki-panel select,.wiki-panel textarea{font:inherit;font-size:12.5px;color:var(--dwiki-fg);background:var(--dwiki-bg);border:1px solid var(--dwiki-line-strong);border-radius:8px;padding:5px 9px;height:31px;outline:none;transition:border-color .15s,box-shadow .15s}
      .wiki-panel textarea{height:auto;min-height:76px;padding:8px 10px;resize:vertical;line-height:1.55}
      .wiki-panel input[type=checkbox]{accent-color:var(--dwiki-brand)}
      .wiki-panel input[type=range]{width:100%;margin:7px 0;accent-color:var(--dwiki-brand)}
      .wiki-panel input[type=text]:focus,.wiki-panel input[type=number]:focus,.wiki-panel input[type=password]:focus,.wiki-panel input:not([type]):focus,.wiki-panel select:focus,.wiki-panel textarea:focus{border-color:var(--dwiki-brand);box-shadow:0 0 0 3px color-mix(in srgb,var(--dwiki-brand-text) 16%,transparent)}
      .wiki-panel input:disabled,.wiki-panel select:disabled,.wiki-panel textarea:disabled{opacity:.55;cursor:not-allowed}
      .dwiki-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:31px;margin:0;padding:0 12px;border-radius:8px;border:1px solid var(--dwiki-line-strong);background:var(--dwiki-bg);color:var(--dwiki-fg);font:inherit;font-size:12px;font-weight:550;white-space:nowrap;cursor:pointer;transition:background .15s,border-color .15s,color .15s}
      .dwiki-btn:hover:not(:disabled){background:var(--dwiki-bg2);border-color:var(--dwiki-fg3)}
      .dwiki-btn:focus-visible{outline:2px solid var(--dwiki-brand);outline-offset:1px}
      .dwiki-btn:disabled{opacity:.45;cursor:not-allowed}
      .dwiki-btn-primary{background:var(--dwiki-brand-text);border-color:var(--dwiki-brand-text);color:var(--dwiki-bg)}
      .dwiki-btn-primary:hover:not(:disabled){background:var(--dwiki-brand-text);border-color:var(--dwiki-brand-text);filter:brightness(1.07)}
      .dwiki-btn-danger{color:var(--dwiki-bad-text);border-color:rgba(196,59,59,.42);background:rgba(196,59,59,.07)}
      .dwiki-btn-danger:hover:not(:disabled){background:rgba(196,59,59,.14);border-color:var(--dwiki-bad)}
      .dwiki-btn-quiet{border-style:dashed;color:var(--dwiki-fg2)}
      .dwiki-linkbtn{appearance:none;display:inline-flex;align-items:center;gap:4px;margin:0;padding:2px 5px;border:0;border-radius:6px;background:transparent;color:var(--dwiki-brand-text);font:inherit;font-size:12px;cursor:pointer}
      .dwiki-linkbtn:hover:not(:disabled){background:rgba(127,127,127,.1);text-decoration:underline}
      .dwiki-linkbtn:focus-visible{outline:2px solid var(--dwiki-brand);outline-offset:1px}
      .dwiki-linkbtn.danger{color:var(--dwiki-bad)}
      .dwiki-linkbtn:disabled{opacity:.45;cursor:not-allowed}
      .dwiki-row{display:flex;flex-wrap:wrap;align-items:center;gap:7px;min-width:0}
      .dwiki-row.between{justify-content:space-between;row-gap:6px}
      .dwiki-rec{padding:11px 12px;border:1px solid var(--dwiki-line);border-radius:10px;background:var(--dwiki-bg);display:flex;flex-direction:column;gap:5px;min-width:0}
      .dwiki-list{display:flex;flex-direction:column;gap:8px}
      .dwiki-rec strong{font-size:13px;font-weight:620;word-break:break-word}
      .dwiki-rec p{font-size:12.5px;color:var(--dwiki-fg2);white-space:pre-wrap;word-break:break-word}
      .dwiki-text{margin:0;font-size:12.5px;color:var(--dwiki-fg2);white-space:pre-wrap;word-break:break-word}
      .dwiki-meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font-size:11px;color:var(--dwiki-fg3);word-break:break-word}
      .dwiki-mono{font:11.5px/17px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dwiki-fg3)}
      .dwiki-col{display:flex;flex-direction:column;gap:3px}
      .dwiki-timeline{display:flex;flex-direction:column;gap:2px;padding:3px 0;font-size:11.5px;color:var(--dwiki-fg3);word-break:break-word}
      .dwiki-pre{margin:0;padding:9px 11px;max-height:280px;overflow:auto;border:1px solid var(--dwiki-line);border-radius:9px;background:var(--dwiki-bg2);color:var(--dwiki-fg);font:11.5px/17px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
      /* 11.5px body text needs AA (4.5:1), not the 3:1 large-text floor. The host's
         label-tertiary measures 3.11-3.71 on the light backgrounds used here, so it is blended
         90% toward the secondary label (measured 4.65 worst case) rather than taken raw. The
         host token itself is untouched — only this panel's hint colour changes. */
      .dwiki-hint{font-size:11.5px;color:color-mix(in srgb,var(--dwiki-fg3) 10%,var(--dwiki-fg2));word-break:break-word}
      .dwiki-empty{padding:14px;text-align:center;font-size:12px;color:var(--dwiki-fg3);border:1px dashed var(--dwiki-line-strong);border-radius:10px}
      .dwiki-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
      .dwiki-table{width:100%;border-collapse:collapse;font-size:12px}
      .dwiki-table th{text-align:left;padding:6px 8px;border-bottom:1px solid var(--dwiki-line);color:var(--dwiki-fg3);font-weight:500;white-space:nowrap}
      .dwiki-table td{padding:6px 8px;border-bottom:1px solid var(--dwiki-line);vertical-align:top;word-break:break-word}
      .dwiki-table tr:last-child td{border-bottom:0}
      .dwiki-table th.dwiki-col-name,.dwiki-table td.dwiki-col-name{min-width:220px;max-width:520px}
      .dwiki-scroll-capped{max-height:340px;overflow-y:auto}
      .dwiki-scroll-capped .dwiki-table thead th{position:sticky;top:0;background:var(--dwiki-bg1);z-index:1}
      .dwiki-table th.dwiki-col-narrow,.dwiki-table td.dwiki-col-narrow{white-space:nowrap;width:1%}
      .dwiki-table tbody tr.on{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}
      .dwiki-bar{display:flex;height:6px;flex:1 1 80px;min-width:60px;max-width:100%;border-radius:999px;background:rgba(127,127,127,.18);overflow:hidden}
      .dwiki-bar-fill{height:100%;border-radius:999px;background:var(--dwiki-chart);transition:width .3s ease}
      .dwiki-bar-label{flex:0 1 110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;color:var(--dwiki-fg3)}
      .dwiki-bar-count{min-width:28px;text-align:right;font-size:11.5px;color:var(--dwiki-fg3);font-variant-numeric:tabular-nums}
      .dwiki-svg{display:block;width:100%;height:auto}
      .dwiki-spark{display:block;width:100%;height:120px}
      .dwiki-svg g[role=button]{cursor:pointer}
      .dwiki-svg g[role=button]:focus-visible{outline:none}
      .dwiki-svg g[role=button]:focus-visible circle{stroke-width:3}
      .dwiki-file{max-width:100%;font-size:12px;color:var(--dwiki-fg2)}
      .dwiki-file::file-selector-button{margin-right:8px;height:28px;padding:0 11px;border:1px solid var(--dwiki-line-strong);border-radius:8px;background:var(--dwiki-bg);color:var(--dwiki-fg);font:inherit;font-size:12px;font-weight:550;cursor:pointer}
      .dwiki-file::file-selector-button:hover{background:var(--dwiki-bg2)}
      .dwiki-toast{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:8px;max-width:min(560px,92vw);padding:9px 14px;border-radius:10px;border:1px solid var(--dwiki-line-strong);background:var(--dwiki-bg);color:var(--dwiki-fg);font-size:12.5px;box-shadow:0 8px 28px rgba(16,24,40,.18);animation:dwiki-in .18s ease}
      .dwiki-toast::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--dwiki-ok);flex:none}
      .dwiki-toast.danger::before{background:var(--dwiki-bad);box-shadow:0 0 0 3px rgba(196,59,59,.16)}
      .dwiki-toast-text{flex:1 1 auto;min-width:0;word-break:break-word}
      .dwiki-wiki{container-type:inline-size;display:flex;flex-direction:column;gap:13px;overflow-wrap:anywhere;margin:0;padding:0;border:0;min-width:0;width:100%}
      .dwiki-wiki-grid>section:only-child{grid-column:1/-1}
      .dwiki-wiki-grid>section:focus{outline:none}
      .dwiki-wiki-grid>section:focus-visible{outline:2px solid var(--dwiki-brand);outline-offset:4px;border-radius:8px}
      .dwiki-wiki-grid>section.dwiki-wiki-catalog:focus-visible{outline:none}
      .dwiki-wiki-catalog:focus-visible h2{text-decoration:underline;text-underline-offset:6px;text-decoration-color:var(--dwiki-brand)}
      .dwiki-wiki .dwiki-card-title{flex-wrap:wrap}
      .dwiki-wiki .dwiki-empty,.dwiki-wiki .dwiki-field>span{color:var(--dwiki-fg2)}
      .dwiki-wiki .dwiki-field{min-width:0}
      .dwiki-wiki form .dwiki-field{flex-basis:220px}
      .dwiki-wiki .dwiki-linkbtn{text-align:left;overflow-wrap:anywhere;max-width:100%}
      .dwiki-wiki .dwiki-barline{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .dwiki-wiki-grid{display:grid;grid-template-columns:minmax(232px,29%) minmax(0,1fr);align-items:start;gap:13px}
      .dwiki-wiki-nav{position:sticky;top:0}
      .dwiki-wiki-search{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px}
      .dwiki-wiki-search input{min-width:0;width:100%}
      .dwiki-wiki-results{display:flex;flex-direction:column;gap:4px;max-height:min(52vh,640px);overflow:auto;padding:4px;margin:-4px}
      .dwiki-wiki-result{display:flex;flex-direction:column;align-items:stretch;gap:2px;text-align:left;cursor:pointer;border:0;border-radius:8px;padding:8px;background:transparent;font:inherit;font-size:12.5px;color:var(--dwiki-fg);overflow-wrap:anywhere}
      .dwiki-wiki-result:hover,.dwiki-wiki-result[aria-current=page]{background:var(--dwiki-bg2)}
      .dwiki-wiki-result[aria-current=page]{box-shadow:inset 3px 0 var(--dwiki-brand);background:color-mix(in srgb,var(--dwiki-brand) 10%,transparent)}
      .dwiki-wiki-result:focus-visible,.dwiki-wiki summary:focus-visible{outline:2px solid var(--dwiki-brand);outline-offset:1px}
      .dwiki-wiki-result .dwiki-hint:first-of-type{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
      .dwiki-wiki-tools{display:flex;align-items:center;gap:8px 13px;flex-wrap:wrap;border-block:1px solid var(--dwiki-line);padding:8px 0}
      .dwiki-wiki-tools .dwiki-wiki-search{flex:0 1 320px;min-width:0;margin-inline-start:auto}
      .dwiki-wiki-crumbs{display:flex;align-items:center;flex-wrap:wrap;gap:6px;color:var(--dwiki-fg2);font-size:12.5px;min-width:0}
      .dwiki-wiki-crumbs:empty{display:none}
      .dwiki-wiki-crumbs:not(:empty)+.dwiki-linkbtn{margin-inline-start:auto}
      .dwiki-wiki-crumbs:not(:empty)+.dwiki-linkbtn+.dwiki-wiki-search{margin-inline-start:0}
      .dwiki-wiki-crumbs .dwiki-linkbtn{padding-inline:0;font-size:inherit}
      .dwiki-wiki-crumbs>*+*::before{content:"/";color:var(--dwiki-fg3);font-weight:400;margin-inline-end:6px}
      .dwiki-wiki-heading{display:flex;align-items:baseline;gap:8px;border-bottom:1px solid var(--dwiki-line);padding-bottom:8px;margin-bottom:4px}
      .dwiki-wiki-heading h2,.dwiki-wiki-article{font-size:19px;line-height:1.4;font-weight:660}
      .dwiki-wiki-heading span,.dwiki-wiki-preview{font-size:12px;color:var(--dwiki-fg2)}
      .dwiki-wiki-topics,.dwiki-wiki-entries{display:grid;gap:8px 13px;grid-template-columns:repeat(auto-fill,minmax(min(100%,225px),1fr))}
      .dwiki-wiki-topic{display:flex;flex-direction:column;gap:7px;padding:13px 15px;border:1px solid var(--dwiki-line);border-radius:12px;background:var(--dwiki-bg1);cursor:pointer;text-align:left;font:inherit;color:var(--dwiki-fg);min-width:0;overflow-wrap:anywhere}
      .dwiki-wiki-topic strong,.dwiki-wiki-entries strong{color:var(--dwiki-brand-text);font-size:14px;font-weight:660}
      .dwiki-wiki-topic:hover{border-color:var(--dwiki-brand);background:color-mix(in srgb,var(--dwiki-brand) 5%,var(--dwiki-bg))}
      .dwiki-wiki-preview{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
      .dwiki-wiki-catalog,.dwiki-wiki-division{display:flex;flex-direction:column;gap:8px;min-width:0}
      .dwiki-wiki-catalog h3{font-size:14px;border-bottom:1px solid var(--dwiki-line);padding-bottom:6px;margin-top:13px}
      .dwiki-wiki-entries{gap:4px 13px}
      .dwiki-wiki-entries .dwiki-wiki-result{min-width:0;justify-content:center}
      .dwiki-wiki-entries .dwiki-wiki-result:hover strong{text-decoration:underline;text-underline-offset:3px}
      .dwiki-wiki-contents{display:flex;flex-direction:column;gap:2px;max-height:min(56vh,640px);overflow:auto;padding:4px;margin:-4px}
      .dwiki-wiki-contents>button{display:flex;gap:8px;padding:6px 8px;cursor:pointer;background:transparent;border:0;border-radius:6px;text-align:left;color:var(--dwiki-brand-text);font:inherit;font-size:12.5px;overflow-wrap:anywhere}
      .dwiki-wiki-contents>button.sub{padding-inline-start:22px}
      .dwiki-wiki-contents>button>span{color:var(--dwiki-fg2);font-variant-numeric:tabular-nums}
      .dwiki-wiki-contents>button:hover{background:var(--dwiki-bg2);text-decoration:underline}
      .dwiki-wiki-contents>button[aria-current]{box-shadow:inset 3px 0 var(--dwiki-brand);font-weight:650;background:color-mix(in srgb,var(--dwiki-brand) 10%,transparent)}
      .dwiki-wiki-topic:focus-visible,.dwiki-wiki-contents>button:focus-visible{outline:2px solid var(--dwiki-brand);outline-offset:1px}
      .dwiki-wiki-reader .dwiki-wiki-text h3{border-bottom:1px solid var(--dwiki-line);padding-bottom:4px;margin-block-start:13px!important}
      @container(max-width:680px){.dwiki-wiki-tools .dwiki-wiki-search{flex-basis:100%}.dwiki-wiki-contents{max-height:24vh}.dwiki-wiki-topics{grid-template-columns:repeat(auto-fill,minmax(min(100%,140px),1fr))}}
      .dwiki-wiki-title{font-size:14px;line-height:1.5;font-weight:660}
      .dwiki-wiki summary{cursor:pointer;font-size:12.5px;font-weight:600;padding:4px 0}
      .dwiki-wiki-text{font-size:13.5px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}
      .dwiki-wiki-text>*+*{margin-block-start:8px!important}
      .dwiki-wiki-text h2{font-size:19px}
      .dwiki-wiki-text :is(h3,h4,h5,h6){font-size:14px;margin-bottom:0}
      .dwiki-wiki-text :is(ul,ol){padding-left:22px;margin-bottom:0}
      .dwiki-wiki-text blockquote{margin:0;border-inline-start:3px solid var(--dwiki-line-strong);padding-left:12px;color:var(--dwiki-fg2)}
      .dwiki-wiki-text code{background:var(--dwiki-bg2);border-radius:4px;padding:1px 4px}
      .dwiki-wiki-text .dwiki-pre{max-height:none}
      .dwiki-wiki-text .dwiki-linkbtn{font-size:inherit;text-decoration:underline;text-underline-offset:3px;padding:0}
      .dwiki-wiki-editor textarea{font:12.5px/1.7 ui-monospace,Consolas,monospace;min-height:38vh;tab-size:4}
      .dwiki-wiki-rel{border-top:1px solid var(--dwiki-line);padding-top:8px;margin-top:4px;font-size:12px;align-items:baseline}
      .dwiki-wiki-compare{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr))}
      .dwiki-wiki-compare section{min-width:0}
      .dwiki-wiki-compare .dwiki-pre{margin-top:4px}
      .dwiki-wiki-change{display:block;white-space:pre-wrap;background:color-mix(in srgb,var(--dwiki-ok) 11%,transparent)}
      .dwiki-wiki-change.removed{background:color-mix(in srgb,var(--dwiki-bad) 11%,transparent)}
      @container(max-width:680px){.dwiki-wiki-grid{grid-template-columns:minmax(0,1fr)}.dwiki-wiki-nav{position:static}.dwiki-wiki-results{max-height:24vh}.dwiki-wiki .dwiki-card{padding:11px 12px}.dwiki-wiki .dwiki-btn{padding:0 9px}}
      @keyframes dwiki-in{from{opacity:0;transform:translate(-50%,-6px)}to{opacity:1;transform:translate(-50%,0)}}
      @media(max-width:760px){.dwiki-head{flex-direction:column;gap:8px;padding:13px 14px 11px}.dwiki-head-actions{justify-content:flex-start}.dwiki-dots{max-width:100%;justify-content:flex-start}.dwiki-alerts{padding:7px 14px 0}.dwiki-tabs{padding:0 8px;margin-top:7px}.dwiki-body{padding:11px 12px 20px}.dwiki-grid,.dwiki-metrics{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}.dwiki-card-body>.dwiki-row>.dwiki-field{flex:1 1 100%}.dwiki-btn{height:30px;padding:0 10px}.dwiki-bar-label{flex:1 1 90px}
      /* Tables keep a readable minimum width and scroll inside .dwiki-scroll instead of being
         squeezed: at 390px a six-column ledger gives each column ~55px, which truncates
         the value knowledge:graph to nowledge:graph. */
      .dwiki-scroll>.dwiki-table{min-width:520px}
      .dwiki-table th,.dwiki-table td{padding:5px 6px}
      .dwiki-table .dwiki-mono{font-size:11px}
      .dwiki-table th.dwiki-col-name,.dwiki-table td.dwiki-col-name{min-width:150px;max-width:260px}}
      /* Touch devices: the 30-31px button is a desktop density choice and is comfortable with a
         mouse, but a finger needs ~44px. Widen only when the primary pointer is coarse, so the
         desktop layout keeps its compactness. */
      @media(pointer:coarse){.dwiki-btn{height:40px;padding:0 14px;font-size:13px}.dwiki-tab{min-height:40px}.dwiki-field input,.dwiki-field select{min-height:40px}}
      @media(prefers-reduced-motion:reduce){.wiki-panel *{transition:none!important;animation:none!important}}
    `

    function button(label, onClick, options = {}) {
      const kind = options.kind || ''
      const base = kind === 'link' ? 'dwiki-linkbtn' : 'dwiki-btn'
      const className = [base, kind === 'primary' && 'dwiki-btn-primary', kind === 'danger' && 'dwiki-btn-danger', kind === 'quiet' && 'dwiki-btn-quiet', options.className].filter(Boolean).join(' ')
      return h('button', { type: 'button', onClick, disabled: options.disabled, className, style: options.style }, label)
    }

    function fmtTime(value) {
      if (!value) return '—'
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('zh-CN', { hour12: false })
    }

    function Badge({ children, kind }) {
      const tone = kind === 'warn' ? 'warn' : kind === 'error' ? 'bad' : kind === 'ok' ? 'ok' : ''
      return h('span', { className: tone ? `dwiki-chip ${tone}` : 'dwiki-chip' }, children)
    }

    function Card({ title, actions, children }) {
      return h('section', { className: 'dwiki-card' },
        title || actions ? h('div', { className: 'dwiki-card-title' },
          title ? h('span', null, title) : h('span'),
          actions ? h('div', { className: 'dwiki-card-actions' }, actions) : null) : null,
        h('div', { className: 'dwiki-card-body' }, children))
    }

    function Field({ label, children, style }) {
      return h('label', { className: 'dwiki-field', style }, h('span', null, label), children)
    }

    function Empty({ children }) {
      return h('div', { className: 'dwiki-empty' }, children)
    }

    function Failure({ error, onRetry }) {
      if (!error) return null
      return h('div', { className: 'dwiki-alert danger', role: 'alert' },
        h('span', null, error),
        onRetry ? button('重试', onRetry, { kind: 'quiet' }) : null)
    }
    // The host can mount the Wiki tab after the chat action has fired. Queue only
    // a locator and return action, never a previously rendered page or excerpt.
    let pendingWiki = null
    let wikiDrafts = { scope: null, items: new Map() }

    function installWikiNavigation(ctx, panelId = 'world-tree') {
      if (!window.addEventListener) return () => {}
      const open = event => {
        const { ref, operationId, path, sessionId, back } = event.detail || {}
        pendingWiki = { ref, operationId, path, sessionId, back: typeof back === 'function' ? back : () => ctx.layout.selectPanel(null) }
        try {
          ctx.layout.selectPanel(panelId)
          event.preventDefault()
        } catch { pendingWiki = null }
      }
      window.addEventListener('memtle:wiki', open)
      const dispose = () => {
        window.removeEventListener('memtle:wiki', open)
        pendingWiki = null
        wikiDrafts = { scope: null, items: new Map() }
      }
      ctx.effect?.(() => dispose, 'dsh-wiki: Wiki navigation')
      return dispose
    }

    function useWikiNavigation(setTab, tab = 'wiki') {
      const [target, setTarget] = useState(null)
      useEffect(() => { if (tab !== 'wiki') setTarget(null) }, [tab])
      useEffect(() => {
        if (!setTab || !window.addEventListener) return
        const accept = () => {
          if (!pendingWiki) return
          setTarget(pendingWiki)
          pendingWiki = null
          setTab('wiki')
        }
        accept()
        window.addEventListener('memtle:wiki', accept)
        return () => window.removeEventListener('memtle:wiki', accept)
      }, [setTab])
      return target
    }

    // A textarea normalizes all line endings to LF. Keep the unedited prefix
    // and suffix verbatim, including mixed CRLF/LF and invisible characters.
    function wikiEdit(raw, value) {
      const old = raw.replace(/\r\n?/g, '\n')
      if (value === old) return raw
      const newline = raw.match(/\r\n?|\n/)?.[0] || '\n'
      let start = 0, end = 0
      while (start < old.length && old[start] === value[start]) start++
      while (end < Math.min(old.length, value.length) - start && old[old.length - end - 1] === value[value.length - end - 1]) end++
      let left = 0, right = raw.length
      for (let i = 0; i < start; i++) left += raw.startsWith('\r\n', left) ? 2 : 1
      for (let i = 0; i < end; i++) right -= raw.endsWith('\r\n', right) ? 2 : 1
      return raw.slice(0, left) + value.slice(start, value.length - end).replace(/\n/g, newline) + raw.slice(right)
    }

    function wikiLinks(items, open) {
      const statuses = { missing: '未找到', missing_anchor: '章节已失效', ambiguous: '同名页面', ambiguous_anchor: '同名章节' }
      return (items || []).map(({ ref, label, title, status, lines }, i) => h('span', { key: i },
        ref ? button([title || label, lines?.length ? `L${lines.join('–')}` : ''].filter(Boolean).join(' · '), () => open({ ref }), { kind: 'link' })
          : h('span', { className: 'dwiki-hint' }, `${label || title}（${statuses[status] || '不可用'}）`)))
    }

    // Deliberately small Markdown subset. Text stays in React text nodes, no
    // embedded resources, HTML sinks or navigation to document-supplied URLs.
    function WikiMarkdown({ text, links, open, articleTitle }) {
      const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)
      const blocks = []
      const targets = new Map()
      for (const { label, ref } of links || []) targets.set(label, targets.has(label) ? null : ref)
      function inline(value) {
        return value.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[\[[^\]\n]+\]\])/g).map((s, i) => {
          if (i % 2 === 0) return s
          if (s.startsWith('`')) return h('code', { key: i }, s.slice(1, -1))
          if (s.startsWith('**')) return h('strong', { key: i }, s.slice(2, -2))
          const label = s.slice(2, -2).split('|').pop()
          const ref = targets.get(label)
          return ref && open ? h('button', { key: i, type: 'button', className: 'dwiki-linkbtn', onClick: () => open({ ref }) }, label) : s
        })
      }
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i], key = i
        if (!line.trim()) continue
        const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
        const heading = /^(#{1,6})\s+(.+)$/.exec(line)
        const list = /^\s*([-+*]|\d+\.)\s+/.exec(line)
        if (fence) {
          const code = []
          while (++i < lines.length && !lines[i].trimStart().startsWith(fence)) code.push(lines[i])
          blocks.push(h('pre', { key, className: 'dwiki-pre' }, code.join('\n')))
        } else if (key === 0 && line === '---' && lines.indexOf('---', 1) > 0) {
          i = lines.indexOf('---', 1)
          blocks.push(h('details', { key }, h('summary', null, '文档属性'), h('pre', { className: 'dwiki-pre' }, lines.slice(1, i).join('\n'))))
        } else if (heading) {
          // The article header already shows the opening title.
          if (articleTitle && i === 0 && line === '# ' + articleTitle && lines.slice(1).some(s => s.trim())) continue
          blocks.push(h(`h${Math.min(heading[1].length + 1, 6)}`, { key }, inline(heading[2])))
        } else if (list) {
          const ordered = /\d/.test(list[1]), marker = ordered ? /^\s*\d+\.\s+/ : /^\s*[-+*]\s+/
          const items = []
          while (i < lines.length && marker.test(lines[i])) {
            items.push(h('li', { key: i }, inline(lines[i].replace(marker, ''))))
            i++
          }
          i--
          blocks.push(h(ordered ? 'ol' : 'ul', { key }, items))
        } else if (line.startsWith('> ')) {
          blocks.push(h('blockquote', { key }, inline(line.slice(2))))
        } else {
          blocks.push(h('p', { key }, inline(line)))
        }
      }
      return blocks.length ? h('article', { className: 'dwiki-wiki-text' }, blocks) : h(Empty, null, '此处暂无正文')
    }

    function wikiCompare(entries) {
      return h('div', { className: 'dwiki-wiki-compare' }, entries.map(([label, value]) => h('section', { key: label },
        h('strong', { className: 'dwiki-hint' }, label),
        h('pre', { className: 'dwiki-pre', tabIndex: 0 }, value == null ? '文件不存在' : value || '空文件'))))
    }

    function WikiDiff({ diff }) {
      const before = diff.before?.split('\n') || [], after = diff.after?.split('\n') || []
      let first = 0, same = 0
      const common = Math.min(before.length, after.length)
      while (first < common && before[first] === after[first]) first++
      while (same < common - first && before.at(-1 - same) === after.at(-1 - same)) same++
      const changes = (lines, sign) => lines.slice(first, lines.length - same).map((line, i) =>
        h('span', { key: i, className: `dwiki-wiki-change${sign === '−' ? ' removed' : ''}` }, `${sign} ${line}`))
      return h(React.Fragment, null,
        h('div', { className: 'dwiki-hint' }, first === common && before.length === after.length ? '前后内容相同' : `第 ${first + 1} 行起的变动范围`),
        h('pre', { className: 'dwiki-pre', tabIndex: 0 }, changes(before, '−'), changes(after, '+')),
        h('details', null, h('summary', null, '查看改动前后全文'), wikiCompare([['改动前', diff.before], ['改动后', diff.after]])),
        diff.conflict && h('div', { className: 'dwiki-alert warn', role: 'alert' }, '当前文件与这次改动有冲突。请对照原文手动处理。'),
        wikiCompare([['当前文件', diff.current], ...(diff.conflict ? [] : [['撤回后', diff.preview]]),
          ...(typeof diff.displaced === 'string' ? [['同时保存的原稿', diff.displaced]] : [])]))
    }

    function WikiSettings({ status, configure, cancel }) {
      const [root, setRoot] = useState('')
      const [workspace, setWorkspace] = useState('')
      const [writable, setWritable] = useState(false)
      const submit = e => {
        e.preventDefault()
        if (root.trim()) configure({ root: root.trim(), writable, ...(workspace.trim() ? { workspace: workspace.trim() } : {}) })
      }
      const connected = status.configured
      return h(Card, { title: connected ? '管理文档库' : '连接本地文档库', actions: connected ? button('收起', cancel, { kind: 'link' }) : null },
        h('p', null, '请只选择愿意共享给当前工作区私人主会话的 Markdown 目录。默认只读。开启写入后，你和 Agent 均可保存修改，原稿会保留在本机历史中。'),
        connected && h('div', { className: 'dwiki-row' },
          button(status.writable ? '切换为只读' : '开启写入', () => configure({ writable: !status.writable })),
          button('断开文档库', () => configure({ root: '' }), { kind: 'danger' })),
        connected && h('p', { className: 'dwiki-hint' }, '切换文档库、权限或工作区会清空当前草稿，原文件不受影响。'),
        h('form', { className: 'dwiki-row', onSubmit: submit },
          h(Field, { label: '文档库绝对路径' }, h('input', { type: 'text', autoComplete: 'off', value: root, onChange: e => setRoot(e.target.value), placeholder: '例如 D:\\Notes\\Projects' })),
          h(Field, { label: '工作区绝对路径（可选）' }, h('input', { type: 'text', autoComplete: 'off', value: workspace, onChange: e => setWorkspace(e.target.value), placeholder: '默认当前工作区' })),
          h('label', { className: 'dwiki-check' }, h('input', { type: 'checkbox', checked: writable, onChange: e => setWritable(e.target.checked) }), '允许写入'),
          h('button', { type: 'submit', className: 'dwiki-btn dwiki-btn-primary', disabled: !root.trim() }, connected ? '换库' : '连接文档库')))
    }

    const wikiMessages = {
      forbidden: '当前身份或工作区没有访问权限，请回到已授权的私人会话。',
      stale_ref: '文档版本已变更，请刷新目录后重新定位。',
      conflict: '保存时文件发生了变化。请核对当前文件和草稿。',
      unsupported: '此文件系统暂不支持安全替换，请在本地编辑器中应用修改。',
      unavailable: '文档库或索引暂时不可用，请检查目录后重试。',
      incomplete: '未能读取整篇原稿，已阻止整页保存。',
      exists: '这个路径已有文件，请更换路径。',
      not_found: '找不到此文件或操作，可能已移动或撤回。',
      invalid_path: '请检查路径和文件名，文档须使用 .md 扩展名。',
      stale_epoch: '文档库或权限已更改，请重新打开。',
      interrupted: '未收到完整回执，请核对历史记录后重试。',
      not_applied: '本次改动未写入，请核对原件后重试。',
    }
    const wikiHistoryLabels = {
      committed: '已保存', unchanged: '无改动', prepared: '等待核对', conflict: '冲突', not_applied: '未写入',
      save: '编辑', create: '新建', update: '更新', append: '追加', replace_body: '替换正文', revert: '撤回',
      human: '用户', agent: 'Agent',
    }
    function wikiReceipt(item) {
      const name = key => wikiHistoryLabels[key] || key
      return h('div', { className: 'dwiki-col' },
        h('strong', null, item.path),
        h('span', { className: 'dwiki-hint' }, [fmtTime(item.at), name(item.actor), name(item.kind), name(item.status)].filter(Boolean).join(' · ')),
        item.reason && h('span', null, item.reason),
        item.source && h('span', { className: 'dwiki-hint' }, `来源 · ${item.source}`))
    }

    // The authorized directory is the only source for the topic index.
    // Leave files at the root directly accessible, even in a flat vault.
    function wikiCatalog(rows) {
      const topics = new Map(), articles = []
      for (const row of rows) {
        const parts = row.path.split('/')
        if (parts.length === 1) { articles.push(row); continue }
        const name = parts[0], division = parts.slice(1, -1).join('/')
        if (!topics.has(name)) topics.set(name, { count: 0, divisions: new Map() })
        const topic = topics.get(name)
        if (!topic.divisions.has(division)) topic.divisions.set(division, [])
        topic.divisions.get(division).push(row)
        topic.count++
      }
      return { topics, articles }
    }

    function WikiDivisions({ topic, selected, division, browse }) {
      const divisions = Array.from(topic.divisions.keys()).filter(Boolean)
      if (!divisions.length) return null
      const link = (path, label) => h('button', { type: 'button', key: path,
        'aria-current': path === division ? 'location' : undefined, onClick: () => browse(path ? selected + '/' + path : selected) }, label)
      return h('aside', { className: 'dwiki-wiki-nav' }, h(Card, { title: '主题分区' },
        h('nav', { className: 'dwiki-wiki-contents', 'aria-label': '主题分区' },
          link('', '全部词条'), divisions.map(name => link(name, name.split('/').join(' › '))))))
    }

    function WikiCatalog({ catalog, selected, division, browse, open, writable }) {
      const { topics, articles } = catalog
      const topic = topics.get(selected)
      function entries(rows) {
        return h('div', { className: 'dwiki-wiki-entries' }, rows.map(row =>
          h('button', { key: row.path, type: 'button', className: 'dwiki-wiki-result',
            title: row.path, 'aria-label': row.title || row.path, onClick: () => open({ ref: row.ref }) },
            h('strong', null, row.title || row.path),
            row.path.split('/').pop().replace(/\.md$/i, '') !== row.title &&
              h('span', { className: 'dwiki-hint' }, row.path.split('/').pop()))))
      }
      if (!topics.size && !articles.length) return h(React.Fragment, null,
        h(Empty, null, '暂无页面'),
        h('p', { className: 'dwiki-hint' }, writable ? '新建页面，或将 Markdown 文件放入文档库。' : '此文档库暂无可读取的 Markdown 页面。'))
      if (topic) {
        const groups = division ? [division] : Array.from(topic.divisions.keys()).filter(Boolean)
        if (!division && topic.divisions.has('')) groups.unshift('')
        const count = division ? topic.divisions.get(division).length : topic.count
        return h(React.Fragment, null,
          h('div', { className: 'dwiki-wiki-heading' }, h('h2', null, selected), h('span', null, `${count} 篇词条`)),
          groups.map(name => h('section', { key: name, className: 'dwiki-wiki-division' },
            (name || groups.length > 1) && h('h3', null, name ? name.split('/').join(' › ') : '主题概览'),
            entries(topic.divisions.get(name)))))
      }
      return h(React.Fragment, null,
        h('div', { className: 'dwiki-wiki-heading' }, h('h2', null, '主题索引'),
          topics.size > 0 && h('span', null, `${topics.size} 个主题`)),
        topics.size > 0 && h('div', { className: 'dwiki-wiki-topics' },
          Array.from(topics, ([name, group]) => {
            const divisions = Array.from(group.divisions.keys()).filter(Boolean)
            const preview = divisions.length ? divisions.map(key => key.split('/')[0]) : group.divisions.get('').map(row => row.title)
            return h('button', { type: 'button', key: name, className: 'dwiki-wiki-topic', 'aria-label': name, onClick: () => browse(name) },
              h('span', { className: 'dwiki-barline' }, h('strong', null, name), h('span', { className: 'dwiki-hint' }, `${group.count} 篇`)),
              h('span', { className: 'dwiki-wiki-preview' }, Array.from(new Set(preview)).slice(0, 3).join(' · ')))
          })),
        topics.size > 0 && articles.length > 0 && h('h3', null, '独立词条'),
        entries(articles))
    }

    function WikiContents({ page, open }) {
      const { anchor, ...whole } = page.ref
      const headings = page.sections.filter(item => item.ref.anchor?.headings)
      const blocks = page.sections.filter(item => item.ref.anchor?.block)
      // Omit the common title, never an independent top-level section.
      const first = headings[0]
      const skipTitle = first && first.title === page.title && headings.slice(1).every(item => item.ref.anchor.headings.length > 1)
      const numbers = []
      return h('nav', { className: 'dwiki-wiki-contents', 'aria-label': '本页目录' },
        h('button', { type: 'button', 'aria-current': !anchor ? 'location' : undefined,
          onClick: () => open({ ref: whole }) }, anchor ? '阅读整页' : '全文'),
        headings.slice(skipTitle ? 1 : 0).map(({ title, ref, lines }) => {
          const depth = ref.anchor.headings.length - (skipTitle ? 1 : 0)
          numbers.length = depth
          numbers[depth - 1] = (numbers[depth - 1] || 0) + 1
          const current = anchor?.headings && anchor.occurrence === ref.anchor.occurrence &&
            anchor.headings.length === ref.anchor.headings.length && anchor.headings.every((name, i) => name === ref.anchor.headings[i])
          return h('button', { key: lines[0], type: 'button', className: depth > 1 ? 'sub' : '',
            'aria-current': current ? 'location' : undefined, onClick: () => open({ ref }) },
            h('span', null, numbers.join('.')), ' ', title)
        }),
        blocks.length > 0 && h('details', null, h('summary', null, `块引用 · ${blocks.length}`), wikiLinks(blocks, open)))
    }

    function WikiPanel({ embedded = false, target, onReturn } = {}) {
      const [status, setStatus] = useState(null)
      const [settings, setSettings] = useState(false)
      const [query, setQuery] = useState('')
      const [results, setResults] = useState(null)
      // Empty string opens the topic index, null keeps the flat file browser.
      const [topic, setTopic] = useState('')
      const catalog = useMemo(() => wikiCatalog(results && !results.term ? results.rows : []), [results])
      const [view, setView] = useState(null)
      const [busy, setBusy] = useState(true)
      const [notice, setNotice] = useState('')
      const [failure, setFailure] = useState(null)
      const active = useRef(null), destination = useRef(null)
      const reader = useRef(null), from = useRef(null), search = useRef(null)
      const [eventTarget, setEventTarget] = useState(null)
      const origin = target || eventTarget
      const back = onReturn || origin?.back
      const canWrite = Boolean(status?.available && status?.writable)
      const editing = view?.kind === 'draft'
      const draft = editing ? view.draft : null
      const directory = Boolean(results && (results.term || topic === null))
      const landing = results && !directory && !view
      const folder = view?.kind === 'page' ? view.path.split('/').slice(0, -1).join('/') : topic || ''
      const [root, ...parts] = folder.split('/')
      const selected = catalog.topics.has(root) ? root : ''
      const group = catalog.topics.get(selected)
      const division = group?.divisions.has(parts.join('/')) ? parts.join('/') : ''
      const scopeOf = info => info?.configured ? JSON.stringify([info.vaultId, info.epoch ?? info.writable]) : null

      function reset(scope = null) {
        wikiDrafts = { scope, items: new Map() }
        setStatus(null)
        setTopic('')
        setSettings(false)
        setResults(null)
        setQuery('')
        setView(null)
        setNotice('')
        from.current = null
      }

      // Ignore superseded responses, including those already parsed when the
      // panel unmounts. All mutations carry the grant used to show the draft.
      async function run(action, retry = true, silent = false) {
        active.current?.abort()
        const controller = new AbortController()
        active.current = controller
        const { signal } = controller
        if (!silent) {
          setFailure(null)
          setNotice('')
          setBusy(true)
        }
        let epoch = status?.epoch, lastMethod
        async function call(method, args = {}) {
          signal.throwIfAborted()
          lastMethod = method
          const data = await request(`/wiki/${method}`, {
            ...(origin?.sessionId ? { sessionId: origin.sessionId } : {}),
            ...(epoch != null && method !== 'status' ? { epoch } : {}), ...args,
          }, signal)
          signal.throwIfAborted()
          if (data.ok !== true) throw Object.assign(new Error(), { code: 'interrupted' })
          if (data.epoch != null) epoch = data.epoch
          return data
        }
        try { await action(call) }
        catch (err) {
          if (signal.aborted) return
          let denied = ['forbidden', 'unauthorized', 'stale_epoch', 'revoked', 'disabled', 'AUTH_REJECTED', 'AUTH_UNAVAILABLE', 'HOST_REJECTED', 'ORIGIN_REJECTED'].includes(err.code)
          let message = wikiMessages[err.code] || err.message || wikiMessages.interrupted
          // Hidden or otherwise inaccessible files also return forbidden. Keep drafts
          // only after a fresh owner check confirms the same writable grant.
          if (err.code === 'forbidden' && wikiDrafts.items.size && !['status', 'configure'].includes(lastMethod)) {
            const info = await call('status').catch(() => null)
            if (signal.aborted) return
            if (info?.available && info.writable === true && wikiDrafts.scope && scopeOf(info) === wikiDrafts.scope) {
              denied = false
              message = '无法访问此文件，草稿已保留。请检查路径或更换文件名。'
              if (!editing) setView(null)
            }
          }
          if (denied) reset()
          else if (err.code === 'unavailable') {
            setStatus(previous => previous && { ...previous, available: false })
            setResults(null)
            if (!editing) setView(null)
          } else if (['stale_ref', 'not_found'].includes(err.code) && !editing) setView(null)
          setFailure({ message, retry: denied ? () => load() : retry ? () => run(action) : null })
        } finally {
          if (!signal.aborted) {
            active.current = null
            setBusy(false)
          }
        }
      }

      function show(next) {
        setView(next)
        setFailure(null)
        destination.current = 'reader'
      }

      async function list(call, term) {
        const data = term ? await call('search', { query: term, limit: 40 }) : await call('list')
        setResults({ term, rows: term ? data.hits : data.pages })
      }

      async function read(call, address) {
        if (address.ref?.kind === 'memory') {
          const evidence = await call('evidence', { ref: address.ref })
          show({ ...evidence, kind: 'evidence' })
          return
        }
        const data = await call('read', address)
        show({ kind: 'page', ...data })
      }

      async function full(call, address) {
        const data = await call('read', { ...address, full: true })
        if (typeof data.text !== 'string' || data.next != null || data.truncated || !data.ref?.rev || data.ref.anchor) {
          throw Object.assign(new Error(), { code: 'incomplete' })
        }
        if (address.ref && ['rev', 'page', 'vaultId'].some(key => data.ref[key] !== address.ref[key])) {
          throw Object.assign(new Error(), { code: 'stale_ref' })
        }
        return data
      }

      async function history(call, path, operationId) {
        const { items } = await call('history', path ? { path } : {})
        if (operationId) {
          const diff = await call('diff', { operationId })
          const item = items.find(row => row.operationId === operationId)
          show({ kind: 'diff', path: diff.path, diff, item, operationId })
        } else show({ kind: 'history', path, items })
      }

      function keepDraft(next, preview = false) {
        wikiDrafts.items.set(next.id, next)
        wikiDrafts.last = next.id
        setView({ kind: 'draft', draft: next, preview })
      }

      async function resume(call, previous) {
        if (!previous.ref) return keepDraft(previous)
        // A stable ID survives a rename. The previous path may now belong to
        // another page, so never use it as an identity fallback.
        const { anchor, ...ref } = previous.ref
        const missing = err => ['stale_ref', 'not_found', 'ambiguous'].includes(err.code)
        let current
        try {
          current = await full(call, { ref })
        } catch (err) {
          if (!missing(err)) throw err
          const { pages } = await call('list')
          const latest = pages.find(row => row.ref.page === ref.page && row.ref.vaultId === ref.vaultId)
          if (latest) {
            try { current = await full(call, { ref: latest.ref }) }
            catch (retryError) { if (!missing(retryError)) throw retryError }
          }
        }
        if (!current || current.unsafe) return keepDraft({ ...previous, current: null, detached: true })
        keepDraft({ ...previous, path: current.path, detached: false, current: current.ref.rev === ref.rev ? null : current })
      }

      function load(link, config) {
        return run(async call => {
          if (config) {
            await call('configure', config)
            reset()
            window.dispatchEvent(new Event('memtle:wiki-change'))
          }
          const info = await call('status')
          const scope = scopeOf(info)
          if (scope !== wikiDrafts.scope) reset(scope)
          setStatus(info)
          setView(null)
          setResults(null)
          if (link?.ref?.kind === 'memory') return read(call, { ref: link.ref })
          if (!info.configured) return
          const synced = await call('sync')
          setStatus({ ...info, ...synced })
          if (synced.available === false) throw Object.assign(new Error(), { code: 'unavailable' })
          const term = config || scope !== scopeOf(status) ? '' : query.trim()
          await list(call, term)
          if (link?.operationId) return history(call, link.path, link.operationId)
          if (link?.ref) return read(call, { ref: link.ref })
          if (link?.path) return read(call, { path: link.path })
          const last = wikiDrafts.items.get(wikiDrafts.last)
          if (last && info.writable) await resume(call, last)
        }, !config)
      }

      useEffect(() => {
        if (target !== undefined) return
        const follow = event => {
          if (!event.detail) return
          setEventTarget({ ...event.detail })
          event.preventDefault()
        }
        window.addEventListener('memtle:wiki', follow)
        return () => window.removeEventListener('memtle:wiki', follow)
      }, [target])
      useEffect(() => {
        void load(origin)
        return () => active.current?.abort()
      }, [origin])
      useEffect(() => {
        function recheck() {
          if (active.current || !status) return
          void run(async call => {
            const info = await call('status')
            if (scopeOf(info) !== scopeOf(status)) {
              reset(scopeOf(info))
              setStatus(info)
              setNotice('文档库或授权已变更，请重新刷新目录。')
            } else if (info.configured && !info.available) {
              throw Object.assign(new Error(), { code: 'unavailable' })
            }
          }, true, true)
        }
        window.addEventListener('focus', recheck)
        return () => window.removeEventListener('focus', recheck)
      }, [status, origin])
      useEffect(() => {
        if (busy || !destination.current) return
        const focus = destination.current === 'reader' ? reader.current : from.current?.isConnected ? from.current : search.current
        destination.current = null
        focus?.focus()
      }, [view, busy, results, topic])

      function browse(name) {
        setTopic(name)
        setQuery('')
        setNotice('')
        setFailure(null)
        setView(null)
        destination.current = 'reader'
        if (results?.term) return find('')
      }

      function open(address) {
        return run(call => read(call, address))
      }
      function returnToList() {
        destination.current = 'list'
        setView(null)
        setFailure(null)
      }
      function find(term) {
        setQuery(term)
        setView(null)
        setResults(null)
        return run(call => list(call, term.trim()))
      }
      function edit(page) {
        const id = page?.ref.page || ''
        const stored = wikiDrafts.items.get(id)
        destination.current = 'reader'
        if (stored) return run(call => resume(call, stored))
        if (!page) return keepDraft({ id, path: selected ? [selected, division].filter(Boolean).join('/') + '/' : '', title: '', text: '' })
        const { anchor, ...ref } = page.ref
        return run(async call => {
          const raw = await full(call, { ref })
          keepDraft({ id, path: raw.path, ref: raw.ref, title: raw.title, text: raw.text, original: raw.text })
        })
      }
      function discard() {
        wikiDrafts.items.delete(draft.id)
        if (draft.ref && !draft.detached) void open({ ref: draft.current?.ref || draft.ref })
        returnToList()
      }
      function change(patch) {
        setFailure(null)
        keepDraft({ ...draft, ...patch, operationId: undefined }, view.preview)
      }

      async function afterWrite(call, result) {
        if (!['committed', 'unchanged'].includes(result.status)) throw Object.assign(new Error(), { code: result.status || 'interrupted' })
        if (draft) wikiDrafts.items.delete(draft.id)
        setView(null)
        setResults(null)
        const summary = result.status === 'unchanged' ? '正文没有变化' : result.removed ? '已撤回创建，可从历史记录恢复' : view?.kind === 'diff' ? '已撤回此次改动' : '已保存'
        setNotice(result.versionChanged ? '先前的操作已完成，但文件随后又有变化。请从历史记录核对改动。'
          : result.indexPending ? `${summary}。索引待更新，请手动刷新。` : summary)
        if (result.indexPending) return
        const info = await call('status')
        if (scopeOf(info) !== scopeOf(status)) { reset(); setStatus(info); return }
        setStatus(info)
        await list(call, results?.term || '')
        if (result.versionChanged) return
        if (result.removed) return history(call, result.path)
        if (result.ref) return read(call, { ref: result.ref })
      }
      function save() {
        if (!canWrite || draft.detached || draft.current) return
        const operationId = draft.operationId || crypto.randomUUID()
        const next = { ...draft, operationId }
        keepDraft(next, view.preview)
        return run(async call => {
          let result
          try {
            result = draft.ref
              ? await call('save', { ref: draft.ref, text: draft.text, operationId })
              : await call('create', { path: draft.path.trim(), title: draft.title.trim() || /^#\s+(.+)$/m.exec(draft.text)?.[1], body: draft.text, operationId })
            if (result.status === 'not_applied') throw Object.assign(new Error(), { code: result.status })
          } catch (err) {
            if (err.code === 'not_applied') keepDraft({ ...draft, operationId: undefined }, view.preview)
            else if (draft.ref && ['stale_ref', 'conflict', 'not_found', 'ambiguous'].includes(err.code)) {
              await resume(call, next)
            }
            throw err
          }
          await afterWrite(call, result)
        }, false)
      }
      function undo() {
        return run(async call => {
          let result
          try { result = await call('revert', { operationId: view.operationId }) }
          catch (err) {
            if (err.code === 'conflict') await history(call, view.path, view.operationId)
            throw err
          }
          await afterWrite(call, result)
        }, false)
      }

      function renderDraft() {
        const current = draft.current
        const isNew = !draft.ref
        const bom = draft.text.startsWith('\uFEFF') ? '\uFEFF' : ''
        const hasHeading = /^#\s+\S/m.test(draft.text)
        const ready = isNew ? draft.path.trim() && !draft.path.trim().endsWith('/') && (draft.title.trim() || hasHeading) : !draft.detached && draft.text !== draft.original
        const review = current || draft.review
        const reapply = () => keepDraft({
          id: draft.id, path: current.path, title: current.title, ref: current.ref,
          text: current.text, original: current.text, review: { original: draft.original, text: draft.text },
        })
        return h(React.Fragment, null,
          h('div', { className: 'dwiki-barline' },
            h('h2', { className: 'dwiki-wiki-title' }, isNew ? '新建页面' : draft.path),
            h('div', { className: 'dwiki-row' },
              button(view.preview ? '继续编辑' : '预览', () => keepDraft(draft, !view.preview)),
              button(isNew ? '创建页面' : '保存', save, { kind: 'primary', disabled: !canWrite || !ready || Boolean(current) }))),
          draft.detached && h('div', { className: 'dwiki-alert warn block', role: 'alert' },
            h('span', null, '无法确认原页面，已停用覆盖保存。可复制草稿，或另存到空闲路径。'),
            h('div', { className: 'dwiki-row' },
              button('复制草稿', () => run(async call => {
                const info = await call('status')
                if (!info.writable || scopeOf(info) !== wikiDrafts.scope) throw Object.assign(new Error(), { code: 'forbidden' })
                try { await navigator.clipboard.writeText(draft.text); setNotice('草稿已复制') }
                catch { setNotice('无法使用剪贴板，请在编辑框内手动复制。') }
              })),
              button('另存为新页面', () => {
                wikiDrafts.items.delete(draft.id)
                keepDraft({ id: 'copy/' + crypto.randomUUID(), path: '', title: draft.title, text: draft.text })
              }))),
          isNew && h('p', { className: 'dwiki-hint' }, '路径示例「天文学/太阳系/地球.md」。第一层是主题，子目录是分区。正文用 ## 标出章节，### 标出小节。'),
          isNew && h('div', { className: 'dwiki-row' },
            h(Field, { label: '相对路径' }, h('input', { type: 'text', value: draft.path, placeholder: '项目/设计.md', onChange: e => change({ path: e.target.value }) })),
            h(Field, { label: '标题' }, h('input', { type: 'text', value: draft.title, placeholder: '原文已有一级标题时可留空', onChange: e => change({ title: e.target.value }) }))),
          review && h('div', { className: 'dwiki-alert warn block', role: 'alert' },
            h('strong', null, current ? '文件已变更，草稿已保留。' : '下方正在编辑最新版本。请从旧草稿中选取要保留的内容。'),
            wikiCompare([['编辑前原稿', current ? draft.original : review.original], ['我的草稿', current ? draft.text : review.text],
              ...(current ? [['当前文件', current.text]] : [])]),
            current && current.ref.page === draft.ref.page && button('在当前文件上重新编辑', reapply),
            current && current.ref.page !== draft.ref.page && h('span', null, '路径已对应其他页面，无法直接应用。')),
          view.preview ? h(WikiMarkdown, { text: isNew && !hasHeading && !/^\uFEFF?---[ \t]*\r?\n/.test(draft.text) ? `# ${draft.title}\n\n${draft.text}` : draft.text })
            : h('label', { className: 'dwiki-field dwiki-wiki-editor' },
              h('span', null, isNew ? 'Markdown 正文' : '完整 Markdown 原稿'),
              h('textarea', {
                value: draft.text.slice(bom.length).replace(/\r\n?/g, '\n'), spellCheck: false,
                onChange: e => change({ text: bom + wikiEdit(draft.text.slice(bom.length), e.target.value) }),
                onKeyDown: e => {
                  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault()
                    if (canWrite && ready && !current) void save()
                  }
                },
              })),
          h('div', { className: 'dwiki-barline' },
            h('span', { className: 'dwiki-hint' }, '草稿仅保留在当前窗口，刷新或退出会丢失。'),
            view.confirm ? h('div', { className: 'dwiki-row' },
              button('取消', () => setView({ ...view, confirm: false })), button('确认放弃', discard, { kind: 'danger' }))
              : button('放弃草稿', () => setView({ ...view, confirm: true }), { kind: 'link' })))
      }

      function renderPage() {
        const anchor = view.ref.anchor
        return h(React.Fragment, null,
          h('div', { className: 'dwiki-barline' },
            h('h2', { className: 'dwiki-wiki-article' }, view.title || view.path),
            h('div', { className: 'dwiki-row' },
              canWrite && button('本页历史', () => run(call => history(call, view.path))),
              canWrite && !view.unsafe && button(wikiDrafts.items.has(view.ref.page) ? '继续草稿' : '编辑', () => edit(view), { kind: 'primary' }))),
          view.unsafe && h('div', { className: 'dwiki-alert warn', role: 'alert' }, '文档标识或结构有歧义，暂时只读。请在本地编辑器中修复。'),
          h('span', { className: 'dwiki-hint' }, [view.path, anchor?.headings?.join(' › ') || anchor?.block].filter(Boolean).join(' · ')),
          directory && h('details', { open: Boolean(anchor) },
            h('summary', null, '本页目录'), h(WikiContents, { page: view, open })),
          h(WikiMarkdown, { text: view.text, links: view.links, open, articleTitle: !anchor && view.title }),
          view.next != null && button('继续阅读', () => run(async call => {
            const next = await call('read', { ref: view.ref, cursor: view.next })
            if (next.ref.rev !== view.ref.rev) throw Object.assign(new Error(), { code: 'stale_ref' })
            setView({ ...view, next: next.next, text: view.text + next.text })
          })),
          h('span', { className: 'dwiki-hint' }, `版本 ${view.ref.rev.slice(0, 10)}`),
          ...[['出链', view.links], ['反向链接', view.backlinks]].map(([label, items]) =>
            h('nav', { key: label, className: 'dwiki-row dwiki-wiki-rel', 'aria-label': label },
              h('strong', null, label), items?.length ? wikiLinks(items, open) : h('span', { className: 'dwiki-hint' }, '暂无'))))
      }

      function renderHistory() {
        if (view.kind === 'diff') {
          const { diff, item, operationId } = view
          return h(React.Fragment, null,
            h('div', { className: 'dwiki-barline' },
              h('h2', { className: 'dwiki-wiki-title' }, '查看改动'),
              button('返回历史', () => run(call => history(call, view.path)), { kind: 'link' })),
            item ? wikiReceipt(item) : h('strong', null, diff.path),
            h('span', { className: 'dwiki-hint' }, `操作号 · ${operationId}`),
            h(WikiDiff, { diff }),
            canWrite && item?.status === 'committed' && !diff.conflict && h('div', { className: 'dwiki-barline' },
              h('span', { className: 'dwiki-hint' }, diff.preview == null ? '撤回后可在历史中恢复此页。' : '撤回会生成一条新记录。'),
              button('撤回此次改动', undo, { kind: 'danger' })))
        }
        return h(React.Fragment, null,
          h('div', { className: 'dwiki-barline' },
            h('h2', { className: 'dwiki-wiki-title' }, view.path ? `历史 · ${view.path}` : '全部历史'),
            view.path && button('打开当前文件', () => open({ path: view.path }), { kind: 'link' })),
          view.items.length ? view.items.map(item => h('div', { key: item.operationId, className: 'dwiki-barline dwiki-wiki-rel' },
            wikiReceipt(item), button('查看改动', () => run(call => history(call, item.path, item.operationId)))))
            : h(Empty, null, '暂无修改记录'))
      }

      function renderReader() {
        if (!view) return h(Empty, null, !results?.rows.length && !results?.term
          ? canWrite ? '还没有页面。从「新建页面」开始，或将 Markdown 文件放入文档库。' : '此文档库暂无可读取的 Markdown 页面。'
          : '选择一个页面或搜索结果，在这里阅读原文。')
        if (editing) return renderDraft()
        if (view.kind === 'evidence') return h(React.Fragment, null,
          h('h2', { className: 'dwiki-wiki-title' }, view.title || '记忆归档'),
          h('span', { className: 'dwiki-hint' }, view.path), h('pre', { className: 'dwiki-pre', tabIndex: 0 }, view.text))
        return view.kind === 'page' ? renderPage() : renderHistory()
      }

      function renderDirectory() {
        const rows = results?.rows || []
        return h('aside', { className: 'dwiki-wiki-nav', 'aria-label': '文档目录' },
          h(Card, { title: results?.term ? `搜索结果 · ${rows.length}` : `文档目录 · ${rows.length}`,
            actions: results?.term ? button('全部页面', () => browse(null), { kind: 'link' }) : null },
            results?.term && h('span', { className: 'dwiki-hint', role: 'status' }, `“${results.term}” · ${rows.length} 条${rows.length === 40 ? '（最多显示 40 条）' : ''}`),
            !busy && rows.length === 0 && h(Empty, null, results?.term ? '未找到匹配的页面' : '暂无页面'),
            h('div', { className: 'dwiki-wiki-results' }, rows.map((row, index) => h('button', {
              type: 'button', key: `${row.path}:${index}`, className: 'dwiki-wiki-result',
              'aria-current': row.path === (draft?.path || view?.path) ? 'page' : undefined,
              onClick: e => { from.current = e.currentTarget; void open({ ref: row.ref }) },
            }, h('strong', null, row.title || row.path),
            h('span', { className: 'dwiki-hint', title: row.path }, [row.path, row.lines && `L${row.lines.join('–')}`].filter(Boolean).join(' · ')),
            row.excerpt && h('span', { className: 'dwiki-hint' }, row.excerpt))))))
      }

      const body = h('fieldset', { className: 'dwiki-wiki', disabled: busy, 'aria-busy': busy, 'aria-label': '本地 Markdown 文档' },
        h('div', { className: 'dwiki-barline' },
          h('div', { className: 'dwiki-row' },
            back && button('返回对话', back, { kind: 'link' }),
            h('strong', { className: 'dwiki-wiki-title' }, '本地 Markdown 文档'),
            status?.configured && h(React.Fragment, null,
              h('span', { className: `dwiki-dot ${status.available ? 'ok' : 'warn'}` }, status.available ? `${status.pages ?? 0} 页` : '索引不可用'),
              h(Badge, { kind: canWrite ? 'ok' : '' }, canWrite ? '可写' : '只读'),
              status.workspaceLabel && h('span', { className: 'dwiki-hint' }, `工作区 · ${status.workspaceLabel}`),
              status.errors > 0 && h(Badge, { kind: 'warn' }, `${status.errors} 项异常`))),
          status?.configured && h('div', { className: 'dwiki-row' },
            !origin?.sessionId && button('文档库设置', () => setSettings(!settings), { kind: 'link' }),
            button('刷新目录', () => load(editing ? undefined : view?.path ? { path: view.path } : null)),
            canWrite && button('全部历史', () => run(call => history(call))),
            canWrite && button(wikiDrafts.items.has('') ? '新建草稿' : '新建页面', () => edit(), { kind: 'primary' }))),
        busy && h('div', { className: 'dwiki-hint', role: 'status' }, '正在核对文档库…'),
        notice && h('div', { className: 'dwiki-alert', role: 'status' }, notice),
        failure && h('div', { className: 'dwiki-alert danger', role: 'alert' },
          h('span', null, failure.message), failure.retry ? button('重试', failure.retry) : button('关闭', () => setFailure(null), { kind: 'quiet' })),
        status && (settings || !status.configured) && h(WikiSettings, { status, configure: args => load(null, args), cancel: () => setSettings(false) }),
        canWrite && wikiDrafts.items.size > 0 && h('div', { className: 'dwiki-row' },
          h('span', { className: 'dwiki-hint' }, '本窗口草稿'),
          ...Array.from(wikiDrafts.items.values(), item => h('button', {
            key: item.id, type: 'button', className: 'dwiki-linkbtn', disabled: draft?.id === item.id,
            onClick: () => { destination.current = 'reader'; void run(call => resume(call, item)) },
          }, item.path || '未命名页面'))),
        results && h('div', { className: 'dwiki-wiki-tools' },
          h('nav', { className: 'dwiki-wiki-crumbs', 'aria-label': 'Wiki 导航' },
            (!landing || selected) && button('主题索引', () => browse(''), { kind: 'link' }),
            selected && (landing ? h('strong', null, selected)
              : h('span', null, button(selected, () => browse(selected), { kind: 'link' }))),
            division && !landing && h('span', null, button(division.split('/').join(' › '), () => browse(folder), { kind: 'link' }))),
          !directory && button('按文件浏览', () => browse(null), { kind: 'link' }),
          h('form', { className: 'dwiki-wiki-search', onSubmit: e => { e.preventDefault(); void find(query) } },
            h('input', { type: 'text', ref: search, value: query, 'aria-label': '搜索 Wiki', placeholder: '搜索标题或正文', onChange: e => setQuery(e.target.value) }),
            h('button', { type: 'submit', className: 'dwiki-btn' }, '搜索'))),
        (results || view) && h('div', { className: 'dwiki-wiki-grid' },
          landing && group && h(WikiDivisions, { topic: group, selected, division, browse }),
          directory ? renderDirectory() : view?.kind === 'page' && h('aside', { className: 'dwiki-wiki-nav' },
            h(Card, { title: '本页目录' }, h(WikiContents, { page: view, open }))),
          landing ? h('section', { ref: reader, tabIndex: -1, className: 'dwiki-wiki-catalog', 'aria-label': '主题浏览' },
            h(WikiCatalog, { catalog, selected, division, browse, open, writable: canWrite }))
          : h('section', { ref: reader, tabIndex: -1, className: 'dwiki-card dwiki-card-body dwiki-wiki-reader', 'aria-label': '文档阅读区' },
            view && directory && h('div', { className: 'dwiki-barline' },
              button(results?.term ? '返回搜索结果' : '返回目录', returnToList, { kind: 'link' })),
            renderReader())))
      return embedded ? body : h('div', { className: 'wiki-panel' },
        h('style', null, WIKI_CSS), h('div', { className: 'dwiki-body' }, h('div', { className: 'dwiki-stack' }, body)))
    }


  return {WikiPanel, installWikiNavigation, useWikiNavigation}
}
