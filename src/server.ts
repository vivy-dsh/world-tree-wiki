import { generate, localModel } from './generate.ts'
import { passages } from './kernel.ts'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import MarkdownIt from 'markdown-it'
import { openSpaces, type Spaces } from './space.ts'
import { fail } from './library.ts'
import { connect } from './weknora.ts'
import { placeLabels } from '../vendor/knj/graph-layout.ts'

const md = new MarkdownIt({ html: false, maxNesting: 32 })
md.renderer.rules.image = () => '[图片]'
const assets = new Map([
  ['/', 'index.html'],
  ['/app.js', 'app.js'],
  ['/style.css', 'style.css'],
])
function layout(rows) {
  const nodes = rows.slice(0, 40).map(({ id, title, edges }, i, list) => {
    const a = ((i - 1) * Math.PI * 2) / (list.length - 1 || 1)
    return {
      id,
      title,
      edges,
      x: i ? 460 + 290 * Math.cos(a) : 460,
      y: i ? 250 + 185 * Math.sin(a) : 250,
    }
  })
  placeLabels(nodes, 920, 500)
  return nodes
}
async function payload(req) {
  let size = 0
  const chunks = []
  for await (const c of req) {
    size += c.length
    if (size > 3400000) fail(413, '请求过大')
    chunks.push(c)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString()) ?? {}
  } catch {
    fail(400, 'JSON 格式有误')
  }
}
export function createHandler(
  spaces: Spaces,
  env: NodeJS.ProcessEnv = {},
  prefix = '',
  model: import('./extract.ts').Model = localModel(env),
  subject?: () => Promise<string>,
  todo?: () => any,
) {
  let remote
  try {
    remote = connect(env)
  } catch {
    console.warn('可选远程配置无效，使用本地库')
  }
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors " +
        (prefix ? "'self'" : "'none'") +
        "; base-uri 'none'; form-action 'none'; object-src 'none'",
    )
    const send = (data, status = 200, type = 'application/json') => {
      res.writeHead(status, { 'Content-Type': type + '; charset=utf-8' })
      res.end(type === 'application/json' ? JSON.stringify(data) : data)
    }
    try {
      const host = prefix ? req.headers.host : '127.0.0.1:' + req.socket.localPort
      const origin = ('encrypted' in req.socket && req.socket.encrypted ? 'https://' : 'http://') + host
      if (
        req.headers.host !== host ||
        (req.headers.origin && req.headers.origin !== origin) ||
        ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])
      )
        fail(403, '仅支持本机同源访问')
      const url = new URL(req.url, 'http://' + host)
      if (!url.pathname.startsWith(prefix + '/')) fail(404, '未知路径')
      let route = url.pathname.slice(prefix.length)
      if (route === '/api/v2/libraries') {
        if (req.method === 'GET') return send(spaces.list())
        if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json'))
          fail(415, '请使用 JSON')
        const body = await payload(req)
        return send(spaces.create(body.name, body.backup))
      }
      const scoped = /^\/api\/v2\/libraries\/([a-z0-9-]+)\/([a-z-]+)$/.exec(route)
      const libraryId = scoped?.[1] ?? 'default'
      const local = spaces.get(libraryId)
      local.files.configure(local.jobs, model)
      if (scoped) {
        const action = scoped[2]
        if (req.method === 'GET') {
          if (action === 'tickets') return send(await local.tickets.view(todo?.()))
          if (action === 'source-map') return send(local.projects.map(url.searchParams.get('q') ?? ''))
          if (action === 'mounts') return send(local.files.list())
          if (action === 'timeline')
            return send(local.topics.timeline(Object.fromEntries(url.searchParams)))
          if (action === 'jobs') return send(local.jobs.list())
          if (action === 'job') return send(local.jobs.read(url.searchParams.get('id')))
          if (action === 'settings')
            return send({
              ...local.settings(),
              projectCapable: !!subject,
              mounts: local.files.list(),
              model: model?.name ?? null,
              managed: !!model?.request,
              budget: local.jobs.budget(),
              usage: local.jobs.usage(),
              backups: spaces.backups(libraryId),
            })
          if (action === 'operations') return send(local.history())
          if (action === 'detail') return send(local.detail(url.searchParams.get('id')))
        }
        if (
          req.method === 'POST' &&
          [
            'mounts',
            'markdown',
            'grant',
            'project',
            'topic',
            'topic-preview',
            'tickets',
            'explore',
            'backup',
            'apply',
            'revert',
            'resolve',
            'compile',
            'budget',
            'job',
          ].includes(action)
        ) {
          if (!req.headers['content-type']?.startsWith('application/json')) fail(415, '请使用 JSON')
          const body = await payload(req)
          if (action === 'tickets') return send(await local.tickets.manage(todo?.(), body))
          if (action === 'topic') return send(local.topics.publish(body))
          if (action === 'topic-preview') return send(local.topics.prepare(body))
          if (action === 'explore') return send(local.explore(body))
          if (action === 'mounts') return send(local.files.manage(body))
          if (action === 'markdown') return send(local.files.mutate(body))
          if (action === 'budget') return send(local.jobs.budget(body))
          if (action === 'compile') return send(local.jobs.start(body, model))
          if (action === 'job') {
            if (body.action === 'cancel') return send(local.jobs.cancel(body.id))
            if (body.action === 'resume' || body.action === 'publish')
              return send(local.jobs.resume(body.id, model, undefined, body.action === 'publish'))
            fail(400, '未知任务动作')
          }
          if (action === 'project')
            return send(
              local.projects.manage(body, body?.action === 'bind' ? await subject?.() : undefined),
            )
          if (action === 'grant') return send(local.configure(body.mode, body.actor))
          if (action === 'backup') return send(spaces.backup(libraryId))
          if (action === 'resolve') return send(local.resolve(body.ref, body.historical === true))
          if ((action === 'revert') !== !!body.operationId) fail(400, '操作类型无效')
          return send(local.apply(body))
        }
        route = '/api/v1/' + action
      }
      const params = url.searchParams
      const source = params.get('source') ?? 'local'
      if (source !== 'local' && source !== 'weknora') fail(400, '未知来源')
      const upstream = source === 'weknora'
      if (upstream && !remote) fail(503, '未配置 WeKnora')
      if (
        req.method === 'POST' &&
        [
          '/api/v1/pages',
          '/api/v1/preview',
          '/api/v1/drafts',
          '/api/v1/transition',
          '/api/v1/generate',
        ].includes(route)
      ) {
        if (upstream) fail(405, '远程库只读')
        if (!req.headers['content-type']?.startsWith('application/json')) fail(415, '只接受 JSON')
        const input = await payload(req)
        if (route === '/api/v1/generate')
          return send(await generate(local.getDraft(input.token), input.mode, model))
        if (route === '/api/v1/drafts') return send(await local.stage(input))
        if (route === '/api/v1/transition') return send(local.transition(input))
        const preview = route === '/api/v1/preview'
        const result = local.save(input, preview)
        if (preview) return send({ ...result, quality: await passages(input.body, '', true) })
        return send(result)
      }
      if (req.method !== 'GET') fail(405, '不支持的方法')
      if (assets.has(route)) {
        const type = route === '/' ? 'text/html' : route.endsWith('js') ? 'text/javascript' : 'text/css'
        return send(readFileSync(new URL('../web/' + assets.get(route), import.meta.url)), 200, type)
      }
      const q = params.get('q') ?? ''
      const signal = AbortSignal.timeout(15000)
      if (q.length > 256) fail(400, '检索词过长')
      if (!upstream) {
        if (route === '/api/v1/maintenance') return send(local.maintenance())
        if (route === '/api/v1/draft') return send(local.getDraft(params.get('token')))
        if (route === '/api/v1/evidence') return send(local.evidence(q, params.get('id')))
        if (route === '/api/v1/original')
          return send(local.original(params.get('id'), Number(params.get('version'))))
      }
      if (route === '/api/v1/status')
        return send({ model: !!model, weknora: !!remote, kernel: true, engine: 'typescript' })
      if (route === '/api/v1/passages' && !upstream) {
        const page = local.read(params.get('id') ?? '')
        if (params.has('version') && Number(params.get('version')) !== page.version)
          fail(409, '页面版本已改变，请重新打开')
        return send({ id: page.id, version: page.version, ...(await passages(page.body, q)) })
      }
      if (route === '/api/v1/pages') {
        const pages = upstream ? await remote.search(q, signal) : local.search(q)
        return send({ pages, graph: layout(pages) })
      }
      if (route === '/api/v1/page') {
        const id = params.get('id') ?? ''
        const v = params.get('version')
        if (upstream && v !== null) fail(400, '远程版本回读尚未开放')
        const p = upstream
          ? await remote.read(id, signal)
          : local.read(id, v === null ? undefined : Number(v), params.get('passive') !== '1')
        return send({ ...p, html: md.render(p.body ?? '') })
      }
      if (route === '/api/v1/evidence' && upstream) return send(await remote.evidence(q, signal))
      fail(404, '未找到接口')
    } catch (e) {
      const status = [400, 403, 404, 405, 409, 413, 415, 502, 503].includes(e.status) ? e.status : 502
      send(
        {
          error:
            !e.status || e.name === 'WeknoraApiError' || e.constructor.name === 'WeknoraApiError'
              ? '请求失败，请检查服务配置与权限'
              : e.message,
        },
        status,
      )
    }
  }
}
export function createApp(file: string, env: NodeJS.ProcessEnv = {}) {
  const local = openSpaces(file, true)
  const server = createServer(createHandler(local, env))
  server.on('close', () => local.close())
  return server
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = resolve(process.env.WORLD_TREE_DATA || '.data')
  mkdirSync(dir, { recursive: true })
  const app = createApp(resolve(dir, 'world-tree.sqlite'), process.env)
  app.listen(Number(process.env.PORT ?? 4488), '127.0.0.1', () =>
    console.log('世界树 http://127.0.0.1:' + (app.address() as import('node:net').AddressInfo).port),
  )
}
