import { createRequire } from 'node:module'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const { default: plugin } = await import(process.env.WORLD_TREE_TEST_ENTRY || '../dist/src/plugin.js')
const dir = process.env.HOST_DSH
const require = createRequire(join(dir, 'package.json'))
const load = (p) => import(pathToFileURL(require.resolve('@deepseek-ai/' + p)))
const { Context } = await load('cordis'),
  { default: Web } = await load('dsh-host-webserver')
const connection = await import(pathToFileURL(join(dir, 'lib/index.js')))
const ctx = new Context()
const { createServer } = await import('node:http')
const endpoint = createServer(async (req, res) => {
  let raw = ''
  for await (const chunk of req) raw += chunk
  const input = JSON.parse(JSON.parse(raw).messages[1].content)
  res.end(
    JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              items: [{ title: '测试正文', kind: 'concept', quote: '测试正文', handle: input[0].handle }],
            }),
          },
        },
      ],
    }),
  )
})
await new Promise((r) => endpoint.listen(0, '127.0.0.1', r))
process.env.WORLD_TREE_CHAT_URL = 'http://127.0.0.1:' + endpoint.address().port
process.env.WORLD_TREE_MODEL = 'local-fixture'
process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'dsh-tree-'))
try {
  await ctx.plugin(Web, { host: '127.0.0.1', port: 0 })
  await ctx.plugin(connection).await()
  const peer = ctx.connection.createPeer({ principal: { kind: 'owner' } })
  ctx.connection.authentication.register({ authenticate: () => peer })
  await ctx.plugin(plugin).await()
  const base = ctx.webServer.getOrigin() + '/dsh-world-tree/'
  const response = await fetch(base + 'api/v1/status')
  console.log(response.status, (await response.text()).slice(0, 130))
  assert.equal(response.status, 200)
  const { chromium } = require(process.env.PW_PATH)
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(4000)
    page.on('pageerror', (e) => console.log(e.message))
    page.on('response', (r) => {
      if (!r.ok()) console.log(r.status(), r.url())
    })
    await page.goto(base)
    await page.locator('#new').click()
    await page.fill('#slug', 'test')
    await page.fill('#body', '# 测试正文')
    await page.locator('#stage').click()
    await page.getByText('发布页面', { exact: true }).click()
    await page.locator('article h1').waitFor()
    console.log('DSH', await page.locator('article h1').textContent())
    const click = (t) => page.getByText(t, { exact: true }).first().click()
    page.on('dialog', (d) => d.accept())
    await click('页面属性')
    await page.getByLabel('目录', { exact: true }).fill('测试目录')
    await click('保存属性')
    await page.getByText('测试目录 · test').waitFor()
    await click('变更记录')
    await page.getByText(/调整页面属性/).click()
    await click('撤销整批')
    await page.getByText('重做整批', { exact: true }).waitFor()
    await click('关闭 ×')
    await click('库设置')
    await page.getByLabel('访问级别').selectOption('auto')
    await click('保存授权')
    await page.getByText('Agent · 自治发布与回滚').waitFor()
    await page.getByLabel('新库名称').fill('新库')
    await click('创建知识库')
    await page.getByText('没有匹配的页面').waitFor()
    await page.locator('#source').selectOption('default')
    await page.locator('article h1').waitFor()
    await click('编纂知识')
    await click('预览计划')
    await click('发布计划')
    await page.getByText('查看变更与回滚', { exact: true }).waitFor()
    await click('关闭 ×')
    await page.locator('#list button[data-id="测试正文"]').click()
    await page.locator('article').getByText('核验来源').waitFor()
    await page.locator('article button').filter({ hasText: '第 1 段' }).click()
    await page.getByText('核验原文', { exact: true }).waitFor()
    await click('关闭 ×')
    await click('编纂任务')
    await page.getByText(/已完成 · test/).click()
    await click('查看变更与回滚')
    await click('撤销整批')
    await page.getByText('重做整批', { exact: true }).waitFor()
    await click('关闭 ×')
    for (const width of [390, 760, 1360]) {
      await page.setViewportSize({ width, height: 860 })
      console.log(width, await page.evaluate(() => document.documentElement.scrollWidth))
    }
    console.log('ok')
  } finally {
    await browser.close()
  }
} finally {
  endpoint.close()
  await ctx.fiber.dispose()
}
