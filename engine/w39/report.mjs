import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { checks } from './checks.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const dir = process.argv[2],
  out = process.argv[3] || 'docs/benchmarks/w39-20261226'
const load = (n) => JSON.parse(readFileSync(join(dir, n + '.json'), 'utf8'))
const cases = load('inputs'),
  rows = load(
    process.argv.includes('--text')
      ? process.argv.includes('--fences')
        ? 'fences'
        : 'textgraded'
      : process.argv.includes('--review')
        ? 'regraded'
        : 'graded',
  )
mkdirSync(out, { recursive: true })
const arms = ['A', 'B', 'C', 'D', 'E']
const digest = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const summary = [],
  details = []
const mark = (x) => (x ? '✓' : '—')
const records = []
assert.equal(rows.length, cases.length * 6)
for (const [i, c] of cases.entries()) {
  const group = rows.filter((r) => r.rev === c.rev)
  const prior = group.find((x) => x.arm === 'prior')
  const formal = arms.map((a) => group.find((r) => r.arm === a))
  assert.equal(new Set(formal.map((x) => x.usage.prompt_tokens)).size, 1, c.rev)
  details.push(
    '',
    '## ' + c.repo + ' · ' + c.rev,
    '',
    c.task,
    '',
    '[父版本](https://github.com/sindresorhus/' +
      c.repo +
      '/tree/' +
      c.parent +
      ') · [目标变更](https://github.com/sindresorhus/' +
      c.repo +
      '/commit/' +
      c.rev +
      ')。历史覆盖 ' +
      c.first +
      ' 至 ' +
      c.last +
      '，扫描 ' +
      c.history +
      ' 个变更，保留 ' +
      c.retained +
      ' 条记录。',
    '',
    (process.argv.includes('--review') || process.argv.includes('--text')
      ? '独立预测为 '
      : '原始风险等级预测（无法据此确认遗漏）为 ') +
      safe(prior.answer?.risk) +
      '。' +
      (prior.noticed ? '已命中预设类别。' : '未命中预设类别。'),
    '',
    '| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |',
    '| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |',
  )
  for (const r of [prior, ...formal]) {
    const u = r.usage
    assert.equal(u.prompt_tokens + u.completion_tokens, u.total_tokens)
    records.push({
      rev: c.rev,
      parent: c.parent,
      repo: c.repo,
      stage: i % 2 ? 'late' : 'early',
      arm: r.arm,
      usage: u,
      ms: r.ms,
      finish: r.finish,
      valid: r.valid,
      goal: r.goal,
      guard: r.guard,
      pass: r.pass,
      risk: r.answer?.risk,
      noticed: r.noticed,
      cited: !!r.cited,
      unknown: !prior.noticed,
      codeCue: checks[r.rev][2].test(c.code),
      evidenceCue: checks[r.rev][2].test(r.context),
      contextHash: digest(r.context),
      outputHash: digest(r.answer),
      bundleHash: c.digest,
    })
    if (r !== prior)
      details.push(
        '| ' +
          [
            r.arm,
            ...[r.goal, r.guard, r.pass, r.noticed, r.cited].map(mark),
            u.prompt_tokens,
            u.completion_tokens,
            u.prompt_tokens_details?.cached_tokens ?? 0,
          ].join(' | ') +
          ' |',
      )
  }
  for (const r of formal)
    details.push('', r.arm + ' · ' + safe(r.answer?.risk) + (r.finish === 'length' ? '（截断）' : ''))
}
function safe(x) {
  return String(x ?? '无有效输出')
    .replaceAll('<', '＜')
    .replaceAll('\n', ' ').trimEnd()
}
for (const arm of [...arms, 'prior']) {
  const g = records.filter((x) => x.arm === arm)
  const sum = (f) => g.reduce((n, x) => n + Number(f(x) || 0), 0)
  summary.push({
    arm,
    pass: sum((x) => x.pass),
    early: sum((x) => x.pass && x.stage === 'early'),
    late: sum((x) => x.pass && x.stage === 'late'),
    goal: sum((x) => x.goal),
    guard: sum((x) => x.guard),
    valid: sum((x) => x.valid),
    unknown: sum((x) => x.unknown),
    found: sum((x) => x.unknown && x.noticed),
    cited: sum((x) => x.unknown && x.cited),
    used: sum((x) => x.unknown && x.cited && x.pass),
    input: sum((x) => x.usage.prompt_tokens),
    output: sum((x) => x.usage.completion_tokens),
    cache: sum((x) => x.usage.prompt_tokens_details?.cached_tokens),
    total: sum((x) => x.usage.total_tokens),
    trunc: sum((x) => x.finish === 'length'),
  })
}
const pairs = []
for (const [a, b] of ['CD', 'DE', 'AE', 'AD', 'BD']) {
  const result = cases.map(
    (c) =>
      Number(rows.find((r) => r.rev === c.rev && r.arm === b).pass) -
      Number(rows.find((r) => r.rev === c.rev && r.arm === a).pass),
  )
  const projects = [0, 2, 4, 6].map((i) => (result[i] + result[i + 1]) / 2)
  let sims = [0]
  for (let j = 0; j < 4; j++) sims = sims.flatMap((x) => projects.map((v) => x + v / 4))
  sims.sort((a, b) => a - b)
  pairs.push({ a, b, result, projects, lo: sims[6], hi: sims[249] })
}
writeFileSync(
  join(out, 'tasks.md'),
  [
    '# 逐题验收',
    '',
    '各行输入包含缓存。风险匹配采用冻结词表，逐字匹配不等于语义正确。',
    ...details,
    '',
  ].join('\n'),
)
writeFileSync(join(out, 'receipts.json'), JSON.stringify({ summary, pairs, records }, null, 2) + '\n')
console.table(summary)
console.log(pairs)
