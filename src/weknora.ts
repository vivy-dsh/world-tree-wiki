import { WeknoraClient } from '../vendor/weknora/client.ts'
import { fail } from './library.ts'

type RemotePage = {
  slug: string
  knowledge_base_id: string
  content: string
  in_links: string[]
  source_refs: string[]
  version: number
  title: string
  out_links: string[]
  summary: string
}
function slugPath(slug) {
  const parts = slug.split('/')
  if (parts.some((p) => !p || p === '.' || p === '..' || /[\\%]/.test(p))) fail(400, '无效的页面地址')
  return parts.map(encodeURIComponent).join('/')
}
export function connect(env) {
  if (!env.WEKNORA_BASE_URL && !env.WEKNORA_KB_ID && !env.WEKNORA_API_KEY) return null
  const url = new URL(env.WEKNORA_BASE_URL)
  const kb = env.WEKNORA_KB_ID
  if (
    !kb ||
    !/^[-\w]+$/.test(kb) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    )
  )
    throw Error('请配置有效知识库 ID 和 HTTPS 或本机 WeKnora API 地址')
  const client = new WeknoraClient({
    baseUrl: url.href.replace(/\/$/, ''),
    apiKey: env.WEKNORA_API_KEY,
    tenantId: env.WEKNORA_TENANT_ID,
    resourceUrls: 'handle',
    requestTimeoutMs: 12000,
    chatTimeoutMs: 30000,
  })
  const prefix = '/knowledgebase/' + kb + '/wiki/pages'
  const project = (p) => ({
    id: p.slug,
    title: p.title || p.slug,
    version: p.version,
    edges: p.out_links ?? [],
    missing: [],
  })
  return {
    async search(query, signal) {
      const result = (await client.fetchJson(
        prefix,
        { method: 'GET', query: { query, page_size: 50 } },
        signal,
      )) as { pages: RemotePage[] }
      if (!Array.isArray(result.pages)) fail(502, 'WeKnora 页面列表格式异常')
      return result.pages.map((p) => ({ ...project(p), excerpt: p.summary, reason: 'direct' }))
    },
    async read(id, signal) {
      const p = (await client.fetchJson(
        prefix + '/' + slugPath(id),
        { method: 'GET' },
        signal,
      )) as RemotePage
      if (!p.slug || p.knowledge_base_id !== kb) fail(502, '无法确认页面所属知识库')
      return {
        ...project(p),
        body: p.content,
        backlinks: p.in_links ?? [],
        sources: p.source_refs ?? [],
        related: [],
        history: [],
      }
    },
    async evidence(query, signal) {
      if (!query.trim()) fail(400, '需要检索词')
      const hits = await client.search({ query, knowledgeBaseIds: [kb], knowledgeIds: [] }, signal)
      return hits.map((h) => ({
        title: h.knowledge_title || h.knowledge_filename,
        id: h.knowledge_id,
        chunk: h.chunk_index,
        text: h.content,
      }))
    },
  }
}
