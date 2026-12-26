import { randomUUID } from 'node:crypto'
import { parsePage } from './parse.mjs'
import { check } from './files.mjs'
import { isSensitiveText } from '../recall/sensitive.mjs'

export function validateText(text) {
  check(typeof text === 'string' && text.isWellFormed() && !text.includes('\0') &&
    !isSensitiveText(text), 'invalid_content', '正文无效，或包含不宜写入的敏感信息')
  return text
}

export function newText({ path, title, body = '' }) {
  validateText(body)
  check(typeof title === 'string' && title.trim() && !/[\r\n]/.test(title),
    'invalid_title', '请填写单行标题')
  const line = body.includes('\r\n') ? '\r\n' : '\n'
  const bom = body.startsWith('\uFEFF') ? '\uFEFF' : ''
  let content = body.slice(bom.length)
  const parsed = parsePage(path, body)
  const heading = parsed.sections.some(s => s.level === 1) ? '' : '# ' + title.trim() + line + line
  const marker = /^---[ \t]*(?:\r\n|\r|\n)/.exec(content)
  let frontmatter
  if (marker) {
    const stop = /^(?:---|\.\.\.)[ \t]*(?:\r\n|\r|\n|$)/m.exec(content.slice(marker[0].length))
    check(stop, 'invalid_markdown', '页面属性缺少结束标记')
    const end = marker[0].length + stop.index + stop[0].length
    frontmatter = content.slice(0, end)
    if (!parsed.id) frontmatter = marker[0] + 'id: ' + randomUUID() + line + frontmatter.slice(marker[0].length)
    if (!/[\r\n]$/.test(frontmatter)) frontmatter += line
    content = content.slice(end)
  } else {
    frontmatter = ['---', 'id: ' + randomUUID(), '---', ''].join(line)
  }
  return bom + frontmatter + heading + content
}

function headings(page) {
  return page.sections.filter(s => s.anchor?.headings).map(s => [s.level, s.anchor.headings])
}

// A heading owns only the text before the next heading (including a subheading).
// Never round-trip the rest of a file through a Markdown or frontmatter serializer.
export function editSection(page, { ref, op, text }) {
  check(['replace_body','append'].includes(op) && typeof text === 'string' && text.trim(), 'invalid_edit', '请指定更新方式与内容')
  validateText(text)
  const { parsed, path } = page
  const source = page.text
  const section = ref.anchor && parsed.sections.find(s => sameAnchor(s.anchor, ref.anchor))
  check(ref.anchor ? section?.anchor?.headings : op === 'append',
    'invalid_anchor', '请指定唯一的标题，或在整页末尾追加')
  const end = section?.bodyEnd ?? source.length
  const start = op === 'append' ? end : section.bodyStart
  const prefix = source.slice(0, start)
  const newline = prefix.match(/(\r\n|\r|\n)[^\r\n]*$/)?.[1] ?? source.match(/\r\n|\n|\r/)?.[0] ?? '\n'
  let change = text.replace(/\r\n?|\n/g, newline)
  if (prefix && !/[\r\n]$/.test(prefix)) change = newline + change
  if ((end < source.length || /[\r\n]$/.test(source)) && !change.endsWith(newline)) change += newline
  const updated = prefix + change + source.slice(end)
  const next = parsePage(path, updated)
  const prevHeadings = headings(parsed)
  const current = headings(next)
  const required = section ? current : current.slice(0, prevHeadings.length)
  const original = parsed.sections.filter(s => s.anchor?.headings)
  const changed = next.sections.filter(s => s.anchor?.headings)
  const delta = updated.length - source.length
  // The same heading text can be injected while swallowing the original
  // heading in a Markdown HTML block. Require the original offsets too.
  const stable = original.every((heading, i) =>
    changed[i]?.start === heading.start + (heading.start >= end ? delta : 0))
  check(stable && !next.unsafe && next.id === parsed.id && JSON.stringify(prevHeadings) === JSON.stringify(required),
    'structure_changed', '修改会改变其他章节，请重新选择范围')
  return updated
}

export function sameAnchor(a, b) {
  if (!a || !b) return !a && !b
  return a.block ? a.block === b.block :
    a.occurrence === b.occurrence && JSON.stringify(a.headings) === JSON.stringify(b.headings)
}
