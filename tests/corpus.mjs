const prose = '中文🌲账本 A.B? 结算。\r\n'
const paragraph = '原始资料。'.repeat(57)
const examples = [
  '',
  '   ',
  '🌲'.repeat(513),
  prose.repeat(120),
  'a'.repeat(16001),
  'x'.repeat(100) + '账本'.repeat(120) + 'y'.repeat(100),
  '# Alpha\n## Beta\n## Gamma\n## Delta\n',
  ('## 页\n' + paragraph + '\n').repeat(7),
  ('第一章 引言\n' + paragraph + '\n').repeat(7),
  ('SECTION\n' + paragraph + '\n').repeat(7),
  ('Chapter 1. Start\n' + prose.repeat(40)).repeat(4),
  ('foo\f' + paragraph).repeat(9),
  '| A | B |\n|---|---|\n' + '| 账本 | abc |\n'.repeat(200),
  '| | |\n|---|---|\n' + '| x | abc |\n'.repeat(200),
  '~~~\n# A\n# B\n# C\n~~~\n',
  '```ts\n' + prose.repeat(600) + '```',
  '$$' + prose.repeat(85) + '$$',
  '![账本](x) [账本](xx) `foo`。'.repeat(90),
]
const ids = {
  target: { id: 'a-b-c', names: ['账本', 'Alpha Co'] },
  candidates: [
    { id: 'b-a', names: [] },
    { id: 'not', names: ['账本'] },
    { id: 'abc', names: ['Other', 'Alpha Corp'] },
    { id: '__proto__', names: ['账本'] },
  ],
}
export function corpus(n = 48) {
  const rows = examples.map((body, i) => ({
    body,
    query: i === 5 ? '账本'.repeat(110) : i === 3 ? 'a.b?' : '账本',
    ...ids,
  }))
  for (const body of [
    'a'.repeat(512),
    'a'.repeat(1300),
    ('很长的句子'.repeat(10) + '。\n').repeat(10),
    '短小重复的循环文字\n'.repeat(80),
    '~~~\n' + 'a'.repeat(1100) + '\n~~~',
    '|' + prose.repeat(5),
    Array.from({ length: 17000 }, (_, i) => String.fromCodePoint(0x4000 + i)).join(''),
  ])
    rows.push({ body, check: true, source: 'x' })
  let seed = 42
  const sample = (a) => a[(seed = (seed * 16807) % 2147483647) % a.length]
  for (let i = 0; i < n; i++) {
    const tokens = [
      prose,
      paragraph,
      '\n\n',
      '\n',
      '## heading\n',
      '苹果。',
      '\n### child\n',
      '\n# root\n',
      'abc\n',
      '- Item\n',
      '\n\n\n',
      '\n1. section\n',
      '\n第一章 初始\n',
      '[x](bar)',
      '`code`',
      '\n```js\n# hi\n```\n',
      '\n| a | b |\n|---|---|\n| 1 | 2 |\n',
    ]
    rows.push({ body: Array.from({ length: 65 }, () => sample(tokens)).join(''), query: '账本' })
  }
  return rows
}
