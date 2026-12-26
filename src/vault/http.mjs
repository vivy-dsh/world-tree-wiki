const prefix = '/dsh-wiki/api'
const DEFAULT_BODY_LIMIT = 512 * 1024
const IMPORT_BODY_LIMIT = 10 * 1024 * 1024

function send(res, status, value) {
  if (res.writableEnded || res.destroyed) return
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(value))
}

function allowedHost(host) {
  const value = String(host ?? '').toLowerCase()
  return /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(value)
}

async function readBody(req, limit = DEFAULT_BODY_LIMIT) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk)
    if (size > limit) {
      const error = new Error(`请求体超过 ${Math.round(limit / 1024)} KB 上限`)
      error.status = 413
      throw error
    }
    chunks.push(Buffer.from(chunk))
  }
  const text = Buffer.concat(chunks).toString('utf8')
  return text.trim() ? JSON.parse(text) : {}
}

function errorPayload(error) {
  return {
    ok: false,
    code: error?.code || 'WIKI_OPERATION_FAILED',
    error: error instanceof Error ? error.message : String(error),
    ...(typeof error?.hint === 'string' && error.hint ? { hint: error.hint } : {}),
  }
}

export function registerWikiHttp(ctx, wiki) {
  return ctx.webServer.register({
    kind: 'prefix',
    path: prefix,
    handler: async (req, res, peer) => {
      const fail = (status, code, error, hint) => send(res, status, { ok: false, code, error, ...(hint ? { hint } : {}) })
      if (!allowedHost(req.headers.host)) {
        return fail(403, 'HOST_REJECTED', '只接受本机访问', '使用本地 DSH 面板打开世界树的本地文档')
      }
      if (req.method !== 'GET' && req.headers.origin) {
        let same = false
        try { same = new URL(req.headers.origin).host.toLowerCase() === String(req.headers.host).toLowerCase() } catch { /* malformed origin */ }
        if (!same) return fail(403, 'ORIGIN_REJECTED', '跨站请求被拒绝', '在 DSH 面板内重试')
      }
      const conn = ctx.get('connection')
      if (conn == null) return fail(503, 'AUTH_UNAVAILABLE', '会话验证不可用', '检查 DSH 连接服务是否已组合')
      if (typeof conn.requestRejection === 'function') {
        const rejection = conn.requestRejection(req)
        if (rejection !== undefined && rejection !== null && rejection !== false) {
          return fail(typeof rejection === 'number' ? rejection : 403, 'AUTH_REJECTED', '会话未通过验证', '重新打开本地面板链接')
        }
      }

      const url = new URL(req.url, 'http://127.0.0.1')
      const route = url.pathname.slice(prefix.length)
      try {
        if (route.startsWith('/wiki/')) {
          // DSH 0.3 passes the authenticated peer to the handler. Loopback
          // and an absent legacy requestRejection are not proof of ownership.
          const origin = (req.socket?.encrypted ? 'https://' : 'http://') + req.headers.host
          if (!wiki || peer?.principal?.kind !== 'owner' || peer.signal?.aborted !== false ||
              req.headers.origin?.toLowerCase() !== origin.toLowerCase())
            return fail(403, 'forbidden', '只能从本机主人面板访问 Wiki')
          if (req.method !== 'POST') return fail(405, 'invalid_method', '请使用 POST')
          if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? ''))
            return fail(415, 'invalid_type', '请使用 JSON')
          let body
          try { body = await readBody(req, IMPORT_BODY_LIMIT) }
          catch (error) { return fail(error.status === 413 ? 413 : 400, 'invalid_body', '请求内容过大或 JSON 无效') }
          const result = await wiki.request(route.slice('/wiki/'.length), body, peer)
          return send(res, 200, { ok: true, ...result })
        }
        return fail(404, 'NOT_FOUND', '未知接口')
      } catch (error) {
        if (res.destroyed) return
        return send(res, error?.status ?? 400, errorPayload(error))
      }
    },
  })
}
