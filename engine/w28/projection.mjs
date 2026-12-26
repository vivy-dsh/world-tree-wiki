import { local } from './local.mjs'
import fs from 'node:fs'
import { join } from 'node:path'
import { segments, candidates, selectionMessages, messages } from '../../dist/src/extract.js'
import { split } from '../../dist/src/split.js'
const { RUN } = process.env
const tag = process.argv[2]
await local(process.env[tag], async (post) => {
  let full = 0,
    compact = 0,
    batches = 0
  async function count(messages) {
    const { prompt } = await post('/apply-template', {
      messages,
      add_generation_prompt: true,
      enable_thinking: false,
    })
    return (await post('/tokenize', { content: prompt, add_special: true, parse_special: true })).tokens
      .length
  }
  for (const name of fs.readdirSync(join(RUN, 'docs'))) {
    const text = fs.readFileSync(join(RUN, 'docs', name), 'utf8')
    for (const batch of segments(split(text).passages.map((c) => ({ text: c.text, handle: '' })))) {
      const rows = candidates(batch)
      const m = rows.length ? selectionMessages(rows) : messages(batch)
      full += await count(m)
      if (rows.length) m[1].content = JSON.stringify(rows.map(({ handle, text }) => ({ handle, text })))
      compact += await count(m)
      batches++
    }
  }
  console.log(JSON.stringify({ tag, batches, full, compact }))
})
