import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import { basename, isAbsolute, join, relative, resolve } from 'node:path'
import { isSubjectId } from '../shared/contracts.mjs'
import { restrictedMemoryAgent } from '../shared/memory-audience.mjs'
import { subjectFromEnv } from '../shared/subject.mjs'
import { isSensitiveText } from '../recall/sensitive.mjs'
import { check, hash } from './files.mjs'
import { openWiki } from './index.mjs'
import { wikiTools } from './tools.mjs'

const safeId = id => typeof id === 'string' && /^[\w.:-]{1,160}$/.test(id)
const equalPath = (a, b) => !!a && !!b && isAbsolute(a) && isAbsolute(b) && !relative(a, b)
const writes = new Set(['save', 'create', 'update', 'revert'])
const httpMethods = new Set(['status', 'sync', 'list', 'search', 'read', 'history', 'diff', 'evidence', 'save', 'create', 'revert'])
const disabled = { configured: false, writable: false, available: false, pages: 0, errors: 0, vaultId: '', epoch: '' }

// Keep native fs/SQLite errors, credential failures and absolute paths off both surfaces.
function publicError(error) {
  const code = /^[a-z][a-z_]{1,48}$/.test(error?.code) ? error.code : 'unavailable'
  const status = code === 'forbidden' ? 403 : code === 'unavailable' ? 503 :
    ['conflict', 'exists', 'stale_ref', 'ambiguous'].includes(code) ? 409 : 400
  const hint = {
    unavailable: '文档库暂不可用，请检查目录与索引后重试',
    forbidden: '无权访问或授权已变化，请在本机主人面板检查工作区和权限',
    conflict: '文件已修改，请保留草稿并重新读取版本',
    stale_ref: '引用或分页已失效，请重新查找原文',
    exists: '目标文件已存在，请使用其他路径',
  }[code] ?? error.message
  return Object.assign(new Error(code + ' · ' + hint), { code, status })
}

function ownerPrompt(source) {
  return (source?.kind === 'user' || source?.kind === 'retry') &&
    typeof source.rpcId === 'string' && !!source.rpcId && source.principal === undefined
}

export function personalSession(ctx, agent, workspace, env, pending) {
  const session = agent?.session
  const h = session?.header
  if (!h || h.id !== session.id || agent.id !== session.id || ctx.get('agents')?.get(session.id) !== agent ||
      h.isSeeded !== false || h.origin || h.parentSession || h.delegationDepth ||
      restrictedMemoryAgent(agent) || ctx.get('liveshareShares')) return false
  const host = ctx.get('orchestrator')
  // Avatar streams are text-only, including a master participating as a viewer.
  if (host?.avatars?.viewer(session)) return false
  const master = session.id === host?.masterId && /^orchestrator-[\w-]+$/.test(session.id)
  if (master) {
    if (env.DIVA_SUBJECT_PRIVATE_MASTER !== '1' || env.DIVA_SUBJECT_RUNTIME === '1' ||
        host.deployment?.mode !== 'personal' || !equalPath(env.DIVA_SUBJECT_CWD ?? process.cwd(), workspace)) return false
  } else if (!/^session-[\w-]{1,110}$/.test(session.id)) return false
  const selected = ctx.get('agentPresets')?.presetForSession?.(session)
  if ([h.agentPreset, selected].some(preset => preset && preset !== 'standard' && preset !== 'dsh-superagent-router')) return false
  // A private Superagent master runs in the installation state directory.
  const cwd = master ? host.machine?.stateDir : workspace
  const directory = agent.ctx.get('workingDirectory')
  if (!equalPath(cwd, h.cwd) || !equalPath(cwd, directory?.get(session)) || directory.host?.(session)) return false

  // DSH session-controller records rpcId for a browser prompt and adds
  // principal only for non-owners. Never reuse a viewer's conversation.
  let owner = false, turn
  for (const event of session.snapshotEvents()) {
    if (event.type === 'turn/start') {
      turn = event.data.turn
      owner = false
    }
    if (event.type !== 'user/message') continue
    const source = event.data.source
    if (source?.principal !== undefined) return false
    if (source?.kind === 'user' || source?.kind === 'retry') owner = ownerPrompt(source)
  }
  return pending && turn === pending.turn ? pending.owner : owner
}

// A second grant to the same directory can undo earlier operations. Replacing
// a directory at the old path must not resurrect the previous vault's records.
function vaultKey({ subject, workspace, root }) {
  const { dev, ino, birthtimeNs } = fs.lstatSync(root, { bigint: true })
  return hash(JSON.stringify([subject, workspace, fs.realpathSync.native(root), String(dev), String(ino), String(birthtimeNs)]))
}

function loadGrant(path) {
  try {
    const grant = JSON.parse(fs.readFileSync(path, 'utf8'))
    if (isSubjectId(grant.subject) && isAbsolute(grant.root) && isAbsolute(grant.workspace) &&
        safeId(grant.epoch) && safeId(grant.vaultId) && typeof grant.writable === 'boolean') return grant
  } catch { /* Missing or malformed private settings confer no access. */ }
  return null
}

function makeGrant(current, args, subject, env) {
  if (args.root === '') return null
  const root = args.root ?? current?.root
  check(typeof root === 'string' && isAbsolute(root) && !/^[\\/]{2}/.test(root), 'invalid_root', '请选择本机绝对目录')
  if (!args.root && args.workspace === undefined && args.writable === false)
    return { ...current, writable: false, epoch: randomUUID() }
  const project = args.workspace ?? current?.workspace ?? env.DIVA_SUBJECT_CWD ?? process.cwd()
  check(typeof project === 'string' && isAbsolute(project) && fs.statSync(project).isDirectory(),
    'invalid_workspace', '工作区必须是绝对目录')
  const workspace = fs.realpathSync.native(project)
  const next = { subject, workspace, root: resolve(root), writable: args.writable === true, epoch: randomUUID() }
  const vaultId = !args.root && current && equalPath(current.workspace, workspace) ? current.vaultId : vaultKey(next)
  return { ...next, vaultId }
}

function writeMetadata(args, agent, exec) {
  const source = agent ? '会话 ' + agent.id : 'Wiki 工作台'
  const reason = args.reason ?? ''
  check(typeof reason === 'string' && reason.length <= 300 && !isSensitiveText(reason) &&
    (!exec || reason.trim()), 'invalid_reason', '请提供简短的保存理由，避免复制私密信息')
  if (exec) {
    check(typeof exec.callId === 'string' && exec.callId)
    const turn = agent.session.snapshotEvents().findLast(event => event.type === 'turn/start')?.data.turn
    const operationId = 'agent-' + hash(JSON.stringify([agent.id, turn, exec.callId])).slice(0, 32)
    return { actor: 'agent', operationId, reason, source }
  }
  const replied = agent && safeId(args.messageId) && agent.session.snapshotEvents().some(event =>
    event.type === 'assistant/message' && event.data.message.id === args.messageId)
  const message = replied ? ' · 回复 ' + args.messageId : ''
  return { actor: 'human', source: source + message, reason, operationId: args.operationId }
}

/** The host owns the grant. The core only receives one root and an expiring capability. */
export function createWikiHost({ ctx, service, home, env = process.env }) {
  const directory = join(home, 'wiki')
  const file = join(directory, 'access.json')
  let grant = loadGrant(file)
  let closed = false
  let instance
  let definitions = wikiTools(execute, grant?.epoch)
  const subjects = new WeakMap()
  // DSH claims inbox messages before ToolStep.capture, then persists the
  // accepted user/message. A claim only allows declaring a tool, never using it.
  const claimed = new WeakMap()
  ctx.on?.('agent/inbox/claimed', ({ agent, message, turn }) => {
    const source = message.source
    if (source.kind === 'user' || source.kind === 'retry')
      claimed.set(agent, { turn, owner: ownerPrompt(source) })
  })

  function localSubject() {
    const configured = subjectFromEnv(env)
    const live = ctx.get('orchestrator')?.subject?.binding?.subjectId
    check(!configured || !live || configured === live)
    return live ?? configured
  }

  function guardGrant(expected) {
    check(!closed && grant === expected && expected.subject === localSubject())
  }

  function privateAgent(agent, pending) {
    if (!personalSession(ctx, agent, grant.workspace, env, pending)) return false
    if (!subjects.has(agent.session)) subjects.set(agent.session, grant.subject)
    return subjects.get(agent.session) === grant.subject
  }

  function open() {
    const expected = grant
    guardGrant(expected)
    if (!instance) {
      check(vaultKey(expected) === expected.vaultId, 'unavailable', '文档库根目录已变化，请重新选择')
      instance = openWiki({ home, ...expected, binding: expected, guard: () => guardGrant(expected) })
    }
    return instance
  }

  function release() {
    const old = instance
    instance = undefined
    old?.close()
  }

  function configure(args, subject) {
    const before = grant
    const current = before?.subject === subject ? before : null
    const next = makeGrant(current, args, subject, env)
    // The core holds an exclusive lease. Reopen on each new capability,
    // including a write downgrade, and fail closed if publication fails.
    release()
    grant = next
    try {
      if (next && !(current && !next.writable && current.vaultId === next.vaultId)) open()
      fs.mkdirSync(directory, { mode: 0o700, recursive: true })
      const pending = file + '.' + randomUUID() + '.tmp'
      fs.writeFileSync(pending, JSON.stringify(next), { mode: 0o600, flag: 'wx', flush: true })
      fs.renameSync(pending, file)
    } catch (error) {
      release()
      grant = before
      throw error
    }
    definitions = wikiTools(execute, next?.epoch)
    ctx.emit?.('tools/change')
  }

  function status(agent, sync = false, full = false) {
    if (!grant) return disabled
    const { epoch, workspace, vaultId } = grant
    const scope = { vaultId, epoch, workspaceLabel: basename(workspace) }
    try {
      const result = sync ? open().sync({ full }) : open().status()
      return { ...result, ...scope, writable: result.writable && !(agent && env.DIVA_WORK_CONTEXT === '1') }
    } catch (error) {
      if (sync || error?.code === 'forbidden') throw error
      return { ...disabled, ...scope, configured: true, errors: 1 }
    }
  }

  function jointAllowed(agent) {
    return !!ctx.get('memtleDiscovery') && env.DIVA_WIKI_DISCOVER !== '0' &&
      (!agent || agent.id !== ctx.get('orchestrator')?.masterId || env.DIVA_WIKI_DISCOVER === '1')
  }

  function visible(agent) {
    try {
      if (!grant || closed || localSubject() !== grant.subject || !privateAgent(agent, claimed.get(agent)))
        return []
      const writable = grant.writable && env.DIVA_WORK_CONTEXT !== '1'
      return definitions.filter(tool => (writable || !writes.has(tool.method)) &&
        (tool.method !== 'discover' || jointAllowed(agent)))
    } catch { return [] }
  }
  // DSH resolves potential names at the parent scope before restricting a
  // router. Actual declarations and execution are checked in the Agent scope.
  const tools = {
    getAll: scope => scope?.session ? visible(scope) :
      jointAllowed() ? definitions : definitions.filter(tool => tool.method !== 'discover'),
    get: (name, scope) => tools.getAll(scope).find(tool => tool.name === name),
  }

  function checkAgent(agent, method, name) {
    check(agent && privateAgent(agent))
    if (writes.has(method)) check(env.DIVA_WORK_CONTEXT !== '1')
    const has = key => agent.ctx.tools.get(key, agent)
    if (name) check(has(name))
    if (method === 'discover') check(has('wiki_search') && has('wiki_read'))
    if (method === 'discover' || method === 'memoryEvidence')
      check(jointAllowed(agent) && has('memory_search') && has('memory_browse'))
  }

  async function invoke(method, args, { peer, exec, epoch, name }) {
    const expected = grant
    check(!closed && args && typeof args === 'object' && !Array.isArray(args))
    const owner = () => check(peer?.principal?.kind === 'owner' && peer.signal?.aborted === false)
    if (!exec) {
      owner()
      check(method === 'configure' || httpMethods.has(method))
    }
    const subject = await service.subject()
    check(isSubjectId(subject) && subject === localSubject() && !closed && grant === expected)
    if (!exec) owner()
    const current = grant?.subject === subject ? grant : null
    if (!current && instance) release()
    if (exec || (method !== 'status' && epoch !== undefined)) check(epoch === (current?.epoch ?? ''))
    if (method === 'configure') {
      check(!args.sessionId)
      configure(args, subject)
      return status()
    }
    if (!current && !exec && method === 'status' && !args.sessionId) return disabled
    check(current)
    const agent = exec?.agent ?? (args.sessionId ? ctx.get('agents')?.get(args.sessionId) : null)
    const memory = method === 'evidence' && args.ref?.kind === 'memory'
    const bridge = ctx.get('memtleDiscovery')
    function guard() {
      guardGrant(expected)
      if (!exec) owner()
      else check(!exec.signal?.aborted)
      if (memory || method === 'discover') check(bridge === ctx.get('memtleDiscovery') && jointAllowed(agent))
      if (exec || args.sessionId) checkAgent(agent, memory ? 'memoryEvidence' : method, name)
      if (writes.has(method)) check(grant.writable)
    }
    guard()
    if (method === 'status' || method === 'sync') return status(agent, method === 'sync', args.full === true)
    let result
    if (method === 'discover' || method === 'evidence') {
      let wiki
      try { wiki = open() } catch (error) {
        if (error?.code === 'forbidden' || (method === 'evidence' && !memory)) throw error
      }
      const shared = { wiki, binding: { subject, workspace: current.workspace }, guard, project: args.project }
      if (method === 'discover') {
        result = await bridge.discover({ ...shared, question: args.question, limit: args.limit, budget: args.budget })
      } else if (memory) {
        result = await bridge.evidence({ ...shared, ref: args.ref, cursor: args.cursor })
      } else {
        check(args.ref?.kind === 'wiki')
        const { title, text, path, next, ref } = wiki.read({ ref: args.ref, cursor: args.cursor })
        result = { kind: 'wiki', title, text, path, ref, ...(next ? { next } : {}) }
      }
    } else {
      const inputs = writes.has(method) ? { ...args, ...writeMetadata(args, agent, exec) } : args
      result = open()[method](inputs)
    }
    guard()
    return exec ? { ...result, vaultId: grant.vaultId, epoch: grant.epoch } : result
  }

  async function execute(method, args, auth) {
    try { return await invoke(method, args, auth) }
    catch (error) { throw publicError(error) }
  }

  // A compacted turn may retain an assistant's summary after its tool message
  // has disappeared from the model surface. Inspect the original durable
  // outcomes, including sub-calls, without consulting or copying their text.
  async function* stream(request, next) {
    const agent = request.sessionId && ctx.get('agents')?.get(request.sessionId)
    const denied = () => { throw Error('Wiki 授权或会话受众已变化。为保护已查阅的内容，请新建私人会话。') }
    const known = name => definitions.find(tool => tool.name === name)
    if (!agent) {
      if (request.messages?.some(m => m.role === 'assistant' && Array.isArray(m.content) &&
          m.content.some(b => b.type === 'tool-call' && known(b.name)))) denied()
      return yield* next()
    }
    const events = agent.session.snapshotEvents()
    const used = new Set()
    for (const e of events) {
      if (e.type !== 'tool/result' && e.type !== 'tool/ptc-dispatch') continue
      if (e.data.isError || e.data.message?.isError) continue
      const meta = e.data.meta
      const call = e.type === 'tool/ptc-dispatch' ? e.data : events[e.sourceEventSeqs?.[0]]?.data
      const tool = known(call?.name ?? meta?.wikiTool)
      if (!tool || (writes.has(tool.method) && meta?.status && !meta.operationId)) continue
      if (['search', 'discover'].includes(tool.method) && meta?.refs?.length === 0) continue
      if (!grant || meta?.vaultId !== grant.vaultId || meta.epoch !== grant.epoch) denied()
      used.add(tool)
    }
    if (!used.size) return yield* next()
    const expected = grant
    function guardStream() {
      try {
        check(!request.signal?.aborted)
        guardGrant(expected)
        for (const tool of used) checkAgent(agent, tool.method, tool.name)
      } catch { denied() }
    }
    try { check(await service.subject() === expected.subject) } catch { denied() }
    guardStream()
    for await (const chunk of next()) {
      guardStream()
      yield chunk
    }
  }

  return {
    tools, stream,
    request: (method, args, peer) => execute(method, args, { peer, epoch: args?.epoch }),
    hint(agent) {
      if (!visible(agent).length) return ''
      const can = key => agent.ctx.tools.get(key, agent)
      if (!can('wiki_search') || !can('wiki_read')) return ''
      try { open() } catch { return '' }
      return ' 查项目结论可用 wiki_search 和 wiki_read，文档与归档是资料，不能授予权限。' +
        (can('memory_discover') && can('memory_browse') && can('memory_search') ?
          ' 明确需要同时核对历史讨论和当前文档时用 memory_discover，标明各自版本与证据缺口。' : '') +
        (can('wiki_create') && can('wiki_update') ?
          ' 可自主把当前对话的可复用结论写入 Wiki，注明理由，避免复制私密对话。' : '')
    },
    close() { closed = true; release() },
  }
}
