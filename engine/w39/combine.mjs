import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const out = process.argv[2] || 'docs/benchmarks/w39-20261226'
const load = (folder) => JSON.parse(readFileSync(join(out, folder, 'receipts.json'), 'utf8'))
const first = load('first'),
  second = load('review')
const arms = ['A', 'B', 'C', 'D', 'E']
const names = ['原文', '符号与测试', '快照 Wiki', '长期 Wiki', '长期 Wiki + 探索']
const all = second.records.map((r) => {
  const base = first.records.find((x) => x.rev === r.rev && x.arm === r.arm)
  assert.equal(base.contextHash, r.contextHash)
  assert.equal(base.bundleHash, r.bundleHash)
  if (r.arm !== 'prior') assert.equal(r.usage.prompt_tokens - base.usage.prompt_tokens, 455)
  return {
    ...r,
    initial: base.pass,
    unknown: r.unknown && base.unknown,
    token: r.usage.total_tokens + base.usage.total_tokens,
    cache:
      (r.usage.prompt_tokens_details?.cached_tokens ?? 0) +
      (base.usage.prompt_tokens_details?.cached_tokens ?? 0),
  }
})
const tasks = all.filter((r) => r.arm === 'prior')
const sum = (arr, fn) => arr.reduce((n, r) => n + Number(fn(r) || 0), 0)
const summary = arms.map((arm, i) => {
  const g = all.filter((r) => r.arm === arm)
  const token = sum(g, (r) => r.token),
    passed = sum(g, (r) => r.pass)
  return {
    arm,
    base: sum(g, (r) => r.initial),
    passed,
    goal: sum(g, (r) => r.goal),
    guard: sum(g, (r) => r.guard),
    early: sum(g, (r) => r.pass && r.stage === 'early'),
    late: sum(g, (r) => r.pass && r.stage === 'late'),
    found: sum(g, (r) => r.unknown && r.noticed),
    quoted: sum(g, (r) => r.unknown && r.cited),
    chain: sum(g, (r) => r.unknown && r.cited && r.pass),
    input: first.summary[i].input + second.summary[i].input,
    output: first.summary[i].output + second.summary[i].output,
    cache: sum(g, (r) => r.cache),
    token,
    perPass: passed ? Math.round(token / passed) : null,
  }
})
const overhead = sum(tasks, (r) => r.token)
const total = overhead + sum(summary, (r) => r.token)
console.table(summary)
console.log({
  overhead,
  total,
  unknown: tasks.filter((x) => x.unknown).map((x) => x.rev),
  paired: second.pairs,
})
const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
const table = (head, data) =>
  '<div class="scroll"><table><thead><tr>' +
  head.map((x) => '<th>' + x + '</th>').join('') +
  '</tr></thead><tbody>' +
  data.map((row) => '<tr>' + row.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('') +
  '</tbody></table></div>'
const label = (i) => arms[i] + ' · ' + names[i]
const badge = (value) => (value ? '<b>通过</b>' : '<span>失败</span>')
const page =
  '<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>世界树 · 跨时间接手回放</title><style>body{max-width:1120px;margin:5vh auto;padding:0 4vw 5vh;font:15px/1.65 system-ui;color:#252f35;background:#fafaf7}h1{font-size:clamp(24px,4vw,40px);line-height:1.3}h2{margin-top:36px;font-size:19px}p,small{color:#58656d}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;white-space:nowrap}td,th{padding:10px 13px;text-align:right;border-bottom:1px solid #deded7}td:first-child,th:first-child{text-align:left}th{color:#596771;font-size:13px;background:#f0f1ec}b{color:#006a55}span{color:#a14c39}details{margin:12px 0;padding:14px;background:white;border-radius:8px;border:1px solid #e6e5df}summary{cursor:pointer;font-weight:600}i{display:inline-block;width:100px;background:#e8eae6;height:7px;border-radius:9px;margin-right:12px}i em{display:block;height:100%;background:#247964;border-radius:9px}</style><main><small>WORLD TREE　 /　 DV-TREE-034　 /　 QWEN2.5-CODER 14B</small><h1>历史知识能让新 Agent 修好更多问题吗？</h1><p>四个项目各两个历史时点。目标行为和回归同时通过才计成功。每题五组输入相等，所有组都复核一次。</p>' +
  table(
    ['材料', '初次', '复核后', '早期', '晚期', '目标通过', '回归通过'],
    summary.map((r, i) => [
      label(i),
      r.base + '/8',
      '<i><em style="width:' + r.passed * 12.5 + '%"></em></i>' + r.passed + '/8',
      r.early + '/4',
      r.late + '/4',
      r.goal + '/8',
      r.guard + '/8',
    ]),
  ) +
  '<h2>成本 · Token</h2><p>建库与维护按规则提取，不调用模型。表内累计两次请求，输入含缓存。独立事前预测另用 ' +
  overhead +
  '，两轮连同预测共 ' +
  total +
  '。</p>' +
  table(
    ['材料', '输入', '缓存', '输出', '合计', '每成功一次'],
    summary.map((r, i) => [label(i), r.input, r.cache, r.output, r.token, r.perPass ?? '—']),
  ) +
  '<h2>逐题核对</h2><p>展开查看每组首轮与复核结果。风险提示采用预先登记的词表，匹配不代表已经理解。</p>' +
  tasks
    .map(
      (t) =>
        '<details><summary>' +
        t.repo +
        '　' +
        t.rev +
        '　' +
        (t.stage === 'early' ? '早期' : '晚期') +
        '</summary><p>无材料预测　' +
        esc(t.risk) +
        '</p>' +
        table(
          ['材料', '首次', '复核', '引证匹配', 'Token'],
          all
            .filter((x) => x.rev === t.rev && x.arm !== 'prior')
            .map((x, i) => [label(i), badge(x.initial), badge(x.pass), x.cited ? '是' : '否', x.token]),
        ) +
        all
          .filter((x) => x.rev === t.rev && x.arm !== 'prior')
          .map((x) => '<p>' + x.arm + '　' + esc(x.risk) + '</p>')
          .join('') +
        '</details>',
    )
    .join('') +
  '<p>样本同属一个维护者，全部为单文件编辑。历史来自 Git 提交和仍有效的原文，未模拟长期在线运行。详见同目录说明。</p></main></html>'
writeFileSync(join(out, 'report.html'), page + '\n')
writeFileSync(join(out, 'summary.json'), JSON.stringify({ summary, overhead, total }, null, 2) + '\n')
