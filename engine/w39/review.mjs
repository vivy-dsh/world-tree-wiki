import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
export function drafts(dir) {
  const rows = readFileSync(join(dir, 'answers.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
  if (rows.length !== 48) throw Error('Incomplete first pass')
  return (rev, arm) => rows.find((x) => x.rev === rev && x.arm === arm)
}
export function diagnose(code, answer) {
  const edits = [...(answer?.edits ?? [])].sort((a, b) => b.start - a.start),
    lines = code.split('\n')
  let limit = lines.length
  if (!edits.length) return 'Missing patch. Supply one.'
  for (const { start, end, body } of edits) {
    if (start < 1 || end < start || end > limit) return 'Invalid or overlapping ranges.'
    lines.splice(start - 1, end - start + 1, body)
    limit = start - 1
  }
  const result = spawnSync(process.execPath, ['--check', '--input-type=module'], {
    input: lines.join('\n'),
    encoding: 'utf8',
    timeout: 3000,
  })
  return result.status === 0
    ? 'Parses. Behavior untested.'
    : result.stderr.split('\n').slice(0, 5).join(' ').slice(0, 155)
}
