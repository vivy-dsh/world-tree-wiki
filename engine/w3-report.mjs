import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const root = process.argv[2] ?? 'docs/benchmarks/w37-20261226'
const load = (name) => JSON.parse(readFileSync(join(root, name + '.json'), 'utf8')).results
const report = [
  '# 逐题核对',
  '',
  '以下为受控先导实验的回执。每行用量按输入、输出分列。导航标签来自历史差异，行为回放按真实函数检查。',
]
const safe = (x) =>
  String(x)
    .replaceAll('|', '／')
    .replace(/[\r\n]/g, ' ')
    .replaceAll('<', '＜')
for (const [name, count] of [
  ['equal', 4],
  ['behavior', 2],
]) {
  const rows = load(name)
  const tasks = new Set(rows.map((r) => r.task))
  assert.equal(tasks.size, count)
  for (const task of tasks) {
    const group = rows.filter((r) => r.task === task)
    const formal = group.filter((r) => r.arm !== 'prior')
    assert.deepEqual(
      formal.map((r) => r.arm),
      ['A', 'B', 'C', 'D'],
    )
    assert.equal(new Set(formal.map((r) => r.usage.prompt_tokens)).size, 1)
    report.push('', '## ' + safe(task), '')
    if (name === 'equal') report.push('实际变更的已有模块包括 ' + group[0].targets.join('、') + '。', '')
    report.push('| 组别 | 选择 | 结果 | 输入 | 输出 | 缓存 |', '| --- | --- | --- | ---: | ---: | ---: |')
    for (const row of group) {
      const { arm, usage: u, selected, answer } = row
      assert.equal(u.total_tokens, u.prompt_tokens + u.completion_tokens)
      if (selected) assert.equal(row.hits, row.targets.filter((x) => selected.includes(x)).length)
      report.push(
        '| ' +
          [
            arm,
            (selected ?? answer.presets).join('、'),
            selected
              ? '命中 ' + row.hits
              : (row.pass ? '通过' : '失败') + '，' + (row.cited ? '引证匹配' : '缺少跨模块引证'),
            u.prompt_tokens,
            u.completion_tokens,
            u.prompt_tokens_details.cached_tokens,
          ]
            .map(safe)
            .join(' | ') +
          ' |',
      )
    }
    if (name === 'behavior')
      for (const { arm, answer } of group)
        report.push(
          '',
          arm +
            ' 提交的文件与引文为 ' +
            safe(answer.files || '空') +
            '，' +
            safe(answer.quote || '空') +
            '。',
        )
  }
}
writeFileSync(join(root, 'tasks.md'), report.join('\n') + '\n')
