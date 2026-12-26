import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const out = process.argv[3] || 'docs/benchmarks/w39-20261226'
const read = (f) => JSON.parse(readFileSync(join(out, f + '.json'), 'utf8'))
const aggregate = read('summary'),
  text = read('blocks/receipts'),
  second = read('review/receipts')
const controls = readFileSync(join(process.argv[2], 'controls.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((s) => JSON.parse(s))
const sum = (rows, fn) => rows.reduce((n, r) => n + Number(fn(r) || 0), 0)
assert.equal(controls.length, 40)
const unknown = new Set(
  second.records
    .filter(
      (r) =>
        r.arm === 'prior' && r.unknown && r.risk && r.rev !== '79b9a64' && !/^high|^low/i.test(r.risk),
    )
    .map((r) => r.rev),
)
for (const item of text.records) {
  const prev = second.records.find((r) => r.rev === item.rev && r.arm === item.arm)
  assert.equal(prev.contextHash, item.contextHash)
  if (item.arm !== 'prior') {
    const group = controls.filter((r) => r.rev === item.rev)
    assert.equal(group.length, 5)
    assert.equal(new Set(group.map((x) => x.arm)).size, 5)
    assert.equal(new Set(group.map((x) => x.usage.prompt_tokens)).size, 1)
  }
}
const blocks = text.summary
  .filter((r) => r.arm !== 'prior')
  .map((g) => {
    const results = text.records.filter((r) => r.arm === g.arm && unknown.has(r.rev))
    const controlsByArm = controls.filter((r) => r.arm === g.arm)
    return {
      ...g,
      priorOmitted: results.length,
      noticedOmission: sum(results, (r) => r.noticed),
      quotedOmission: sum(results, (r) => r.cited),
      appliedOmission: sum(results, (r) => r.cited && r.pass),
      falseChanges: sum(controlsByArm, (r) => r.edit),
      controlTokens: sum(controlsByArm, (r) => r.usage.total_tokens),
    }
  })
const patch = sum(blocks, (r) => r.total),
  audit = sum(blocks, (r) => r.controlTokens)
const totals = {
  earlyAndReview: aggregate.total,
  includesPredictions: aggregate.overhead,
  patch,
  audit,
  all: aggregate.total + patch + audit,
}
writeFileSync(join(out, 'controls.json'), JSON.stringify({ controls, blocks, totals }, null, 2) + '\n')
console.log(totals)
console.table(blocks)
console.log('omitted', ...unknown)

const names = ['原文', '符号与测试', '快照 Wiki', '长期 Wiki', '长期 Wiki + 探索']
const fences = read('fences/receipts')
const add =
  '<section id="appendix"><h2>原文替换对照与无风险检查</h2><p>单独运行，不和首轮择优。只去除代码围栏的离线重判不再调用模型。误报表示已有行为满足要求时仍建议修改。</p><div class="scroll"><table><thead><tr><th>材料</th><th>可执行</th><th>全部通过</th><th>去围栏后通过</th><th>无风险误报</th><th>替换用量</th><th>检查用量</th></tr></thead><tbody>' +
  blocks
    .map(
      (r, i) =>
        '<tr><td>' +
        r.arm +
        ' · ' +
        names[i] +
        '</td><td>' +
        r.valid +
        '/8</td><td>' +
        r.pass +
        '/8</td><td>' +
        fences.summary[i].pass +
        '/8</td><td>' +
        r.falseChanges +
        '/8</td><td>' +
        r.total +
        '</td><td>' +
        r.controlTokens +
        '</td></tr>',
    )
    .join('') +
  '</tbody></table></div><p>实验总消耗 ' +
  totals.all +
  ' Token，包括预测、两轮编辑、原文替换和无风险检查。累计建库及维护额外消耗 0 模型 Token。</p></section>'
const html = join(out, 'report.html')
const original = readFileSync(html, 'utf8').replace(/<section id="appendix">.*?<\/section>/, '')
writeFileSync(
  html,
  original.replace(/<h2>逐题核对(?: · 行号编辑)?<\/h2>/, add + '<h2>逐题核对 · 行号编辑</h2>'),
)
