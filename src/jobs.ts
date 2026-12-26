import { policy } from './policy.ts'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { fail } from './library.ts'
import { digest, human, type Actor } from './changes.ts'
import {
  infer,
  candidates,
  selectionMessages,
  materialize,
  messages,
  parseFacts,
  plan,
  promptVersion,
  segments,
  type Source,
  type Fact,
  type Model,
  type Piece,
} from './extract.ts'

const defaults = { dailyTokens: 100000, tokens: 32000, calls: 12, pages: 16, seconds: 180 }
const max = { tokens: 500000, calls: 100, pages: 100, seconds: 1800 }
const terminal = ['completed', 'no_change', 'cancelled']
type Input = {
  sources: Source[]
  idempotencyKey: string
  mode: 'preview' | 'publish' | 'retract'
  reason: string
}
function limits(data) {
  for (const [key, cap] of Object.entries(max))
    if (!Number.isSafeInteger(data?.[key]) || data[key] < 1 || data[key] > cap)
      fail(400, '预算值不合法 · ' + key)
  const dailyTokens = data.dailyTokens ?? defaults.dailyTokens
  if (!Number.isSafeInteger(dailyTokens) || dailyTokens < 1 || dailyTokens > 100000000)
    fail(400, '每日 Token 上限无效')
  const { money = null, inputPrice = null, outputPrice = null } = data
  if ([money, inputPrice, outputPrice].some((v) => v !== null && (!Number.isFinite(v) || v < 0)))
    fail(400, '费用配置无效')
  return {
    ...Object.fromEntries(Object.keys(max).map((k) => [k, data[k]])),
    dailyTokens,
    money,
    inputPrice,
    outputPrice,
  }
}
export function compiler(db, libraryId: string, ops, snapshot) {
  db.exec(`CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,actor TEXT,key TEXT,signature TEXT,data TEXT,lease TEXT,expires INTEGER,UNIQUE(actor,key));
 CREATE TABLE IF NOT EXISTS step_sources(source TEXT,hash TEXT,PRIMARY KEY(source,hash));
 CREATE TABLE IF NOT EXISTS steps(hash TEXT PRIMARY KEY,result TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS daily_usage(day TEXT PRIMARY KEY,used INTEGER NOT NULL,held INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS budget(id INTEGER PRIMARY KEY,data TEXT);
 PRAGMA user_version=2;`)
  const active = new Map<string, { controller: AbortController; lease: string }>()
  let closed = false
  function budget(data?) {
    if (data !== undefined)
      db.prepare('INSERT OR REPLACE INTO budget VALUES(1,?)').run(JSON.stringify(limits(data)))
    return {
      ...defaults,
      ...JSON.parse(db.prepare('SELECT data FROM budget WHERE id=1').get()?.data ?? '{}'),
    }
  }
  function usage() {
    const day = new Date().toISOString().slice(0, 10)
    const values = db.prepare('SELECT used,held FROM daily_usage WHERE day=?').get(day) ?? {
      used: 0,
      held: 0,
    }
    return { day, ...values, remaining: Math.max(0, budget().dailyTokens - values.used - values.held) }
  }
  function reserve(amount: number, limit: number) {
    const day = new Date().toISOString().slice(0, 10)
    db.prepare('INSERT OR IGNORE INTO daily_usage VALUES(?,0,0)').run(day)
    const changed = db
      .prepare('UPDATE daily_usage SET held=held+? WHERE day=? AND used+held+?<=?')
      .run(amount, day, amount, limit)
    if (!changed.changes) fail(409, '知识库每日 Token 预算不足')
    return (used: number) =>
      db.prepare('UPDATE daily_usage SET held=held-?,used=used+? WHERE day=?').run(amount, used, day)
  }
  function inspect(row) {
    const job = JSON.parse(row.data)
    if (row.lease && row.expires < Date.now()) {
      job.state = 'interrupted'
      job.error = '租约到期，检查点可恢复'
    }
    return job
  }
  function read(id: string, actor: Actor = human) {
    ops.authorize(actor, 'compile')
    const row = db.prepare('SELECT * FROM jobs WHERE id=?').get(id)
    if (
      !row ||
      (actor.id !== 'owner' && (row.actor !== actor.id || JSON.parse(row.data).epoch !== actor.epoch))
    )
      fail(404, '任务不存在')
    const info = inspect(row)
    if (info.sources.some((s) => ops.files.status(s.pageId) === 'revoked')) fail(403, '来源授权已撤销')
    return info
  }
  function list() {
    return db
      .prepare('SELECT * FROM jobs ORDER BY rowid DESC LIMIT 60')
      .all()
      .filter((r) => !inspect(r).sources.some((s) => ops.files.status(s.pageId) === 'revoked'))
      .map((r) => {
        const { plan, ...summary } = inspect(r)
        return { ...summary, pages: plan?.length ?? 0 }
      })
  }
  function start(input: Input, model: Model | null, actor: Actor = human) {
    ops.authorize(actor, 'compile')
    const { sources, idempotencyKey: key, reason, mode } = input
    if (
      !Array.isArray(sources) ||
      !sources.length ||
      sources.length > 32 ||
      !['publish', 'preview', 'retract'].includes(mode) ||
      typeof key !== 'string' ||
      !key.trim() ||
      key.length > 160 ||
      typeof reason !== 'string' ||
      !reason.trim() ||
      reason.length > 800
    )
      fail(400, '需要来源、编纂方式、理由及请求键')
    const signature = digest(JSON.stringify([sources, reason, mode]))
    const old = db.prepare('SELECT * FROM jobs WHERE actor=? AND key=?').get(actor.id, key)
    if (old) {
      if (old.signature !== signature) fail(409, 'KEY_REUSED')
      return read(old.id, actor)
    }
    if (new Set(sources.map((s) => s.pageId)).size !== sources.length) fail(400, '来源重复')
    for (const s of sources) {
      if ('libraryId' in s && s.libraryId !== libraryId) fail(400, '库不一致')
      const p = ops.resolve({ libraryId, pageId: s.pageId, revision: s.revision })
      if (p.meta.claims?.length || p.meta.target) fail(409, '请使用原始资料页')
    }
    const job = {
      id: randomUUID(),
      sources: sources.map(({ pageId, revision }) => ({
        pageId,
        revision,
        ...(ops.files.status(pageId) ? { mountEpoch: ops.files.epoch(pageId) } : {}),
      })),
      mode,
      reason,
      actor: actor.id,
      epoch: ops.policy(actor.id).epoch,
      created: Date.now(),
      state: 'queued',
      calls: 0,
      reused: 0,
      input: 0,
      output: 0,
      estimated: false,
      reserved: 0,
      elapsed: 0,
      budget: budget(),
      model: model?.name ?? null,
      plan: [],
      attempts: 0,
    }
    db.prepare('INSERT INTO jobs VALUES(?,?,?,?,?,NULL,0)').run(
      job.id,
      actor.id,
      key,
      signature,
      JSON.stringify(job),
    )
    return resume(job.id, model, actor)
  }
  function cancel(id: string, actor = human) {
    const job = ops.tx(() => {
      const j = read(id, actor)
      if (terminal.includes(j.state)) fail(409, '已结束，请从变更记录回滚')
      j.state = 'cancelled'
      db.prepare('UPDATE jobs SET data=?,lease=NULL,expires=0 WHERE id=?').run(JSON.stringify(j), id)
      return j
    })
    active.get(id)?.controller.abort()
    return job
  }
  function resume(id: string, model: Model | null, actor = human, publish = false) {
    const lease = randomUUID()
    const j = ops.tx(() => {
      const j = read(id, actor)
      if (terminal.includes(j.state) || active.has(id) || (j.state === 'preview' && !publish))
        fail(409, '任务已结束或执行中')
      if (j.actor !== actor.id || j.epoch !== ops.policy(j.actor).epoch)
        fail(403, '原始授权已变更，请重新发起')
      if (j.model && j.model !== model?.name && j.mode !== 'retract') fail(409, '模型变化，请新建任务')
      if (publish && j.state !== 'preview') fail(409, '没有待发布的计划')
      if (j.attempts >= 3) fail(409, '重试次数已耗尽')
      if (publish) j.mode = 'publish'
      j.model = model?.name ?? null
      j.state = 'queued'
      j.error = ''
      j.attempts++
      const changed = db
        .prepare('UPDATE jobs SET data=?,lease=?,expires=? WHERE id=? AND (lease IS NULL OR expires<?)')
        .run(JSON.stringify(j), lease, Date.now() + 120000, id, Date.now())
      if (!changed.changes) fail(409, '任务已被领取')
      return j
    })
    const controller = new AbortController()
    active.set(id, { controller, lease })
    setImmediate(() => void execute(j, lease, actor, model, controller).finally(() => active.delete(id)))
    return read(id, actor)
  }
  async function execute(
    j,
    lease: string,
    actor: Actor,
    model: Model | null,
    controller: AbortController,
  ) {
    const started = Date.now(),
      prior = j.elapsed
    function price(added = 0) {
      const { inputPrice, outputPrice } = j.budget
      if (inputPrice == null || outputPrice == null) return null
      return (
        (j.input * inputPrice +
          j.output * outputPrice +
          (j.reserved + added) * Math.max(inputPrice, outputPrice)) /
        1e6
      )
    }
    function verifyCost(added = 0) {
      const bound = Math.min(j.budget.money ?? Infinity, budget().money ?? Infinity)
      if (Number.isFinite(bound) && (price(added) === null || price(added) > bound))
        fail(409, '费用上限或单价缺失')
    }
    const elapsed = () => prior + Date.now() - started
    function save(state: string, finish = false) {
      if (closed) return
      j.state = state
      j.elapsed = elapsed()
      j.cost = price()
      const result = db
        .prepare('UPDATE jobs SET data=?,lease=?,expires=? WHERE id=? AND lease=?')
        .run(JSON.stringify(j), finish ? null : lease, Date.now() + 120000, j.id, lease)
      if (!result.changes) fail(409, '已取消或任务已转交')
    }
    function guard() {
      if (closed || controller.signal.aborted) fail(409, '已取消')
      ops.authorize(actor, 'compile')
      if (ops.policy(j.actor).epoch !== j.epoch) fail(403, '授权已变更')
      const row = db.prepare('SELECT lease FROM jobs WHERE id=?').get(j.id)
      if (row?.lease !== lease) fail(409, '租约已失效')
      const current = budget()
      if (elapsed() >= Math.min(current.seconds, j.budget.seconds) * 1000) fail(409, '时间预算耗尽')
      for (const s of j.sources) {
        if ((s.mountEpoch ?? 0) !== ops.files.epoch(s.pageId)) fail(403, '目录授权已变更')
        ops.resolve({ libraryId, ...s })
      }
    }
    try {
      guard()
      const ids = new Set<string>(j.sources.map((s) => s.pageId))
      const facts: Fact[] = []
      const refs = j.sources.map((s) => ({ libraryId, ...s }))
      if (j.mode !== 'retract') {
        if (!model) fail(503, '未配置本地模型，离线摘录和手工编辑仍可用')
        for (const s of j.sources) {
          const p = ops.resolve({ libraryId, ...s })
          const chunks = ops.files.status(p.id)
            ? ops.files.pieces(p.id, p.version)
            : p.hash
              ? JSON.parse(db.prepare('SELECT chunks FROM originals WHERE hash=?').get(p.hash).chunks)
              : [{ text: p.body }]
          const pieces: Piece[] = chunks.map((c, i) => ({
            text: c.text,
            handle: '',
            ref: ops.ref(p.id, p.version, i + 1),
          }))
          const scoped =
            model.selectEvidence && ops.files.status(p.id)
              ? policy(p.body, ops.files.read(p.id, p.version).path, pieces)
              : null
          const before = facts.length
          if (scoped) {
            facts.push(...scoped.contracts)
            j.extraction = 'structured'
          }
          const collect = (parsed: Fact[]) => {
            for (const f of parsed) {
              if (scoped) {
                if (facts.slice(before).some((old) => old.quote === f.quote)) continue
                f.title = scoped.title
                f.facet = '说明'
              }
              facts.push(f)
            }
          }
          for (const batch of segments(scoped ? scoped.narrative : pieces)) {
            guard()
            const rows = scoped ? candidates(batch) : []
            if (scoped && !rows.length) continue
            const choices = rows.length ? rows : undefined
            const input = choices ? selectionMessages(choices) : messages(batch)
            const hash = digest(
              JSON.stringify([
                choices ? promptVersion + '-structured-1' : promptVersion,
                j.epoch,
                libraryId,
                model.name,
                model.url?.href ?? model.cacheKey ?? 'local',
                p.id,
                ...(choices ? [choices.map((c) => [c.source, c.title])] : []),
                input,
              ]),
            )
            const cached = db.prepare('SELECT result FROM steps WHERE hash=?').get(hash)
            if (cached) {
              collect(parseFacts(cached.result, batch, !!choices))
              j.reused++
              continue
            }
            let success = false
            for (let i = 0; i < 2 && !success; i++) {
              guard()
              const cap = budget()
              const maxOutput = choices ? 240 : 1200
              const estimate = Buffer.byteLength(JSON.stringify(input)) + maxOutput
              verifyCost(estimate)
              if (
                j.calls >= Math.min(j.budget.calls, cap.calls) ||
                j.input + j.output + j.reserved + estimate > Math.min(j.budget.tokens, cap.tokens)
              )
                fail(409, '调用或 Token 预算不足')
              const settle = reserve(
                estimate,
                Math.min(j.budget.dailyTokens ?? cap.dailyTokens, cap.dailyTokens),
              )
              const priorTokens = j.input + j.output
              j.calls++
              j.reserved += estimate
              save('extracting')
              try {
                const remaining = Math.min(j.budget.seconds, cap.seconds) * 1000 - elapsed()
                const result = await infer(
                  model,
                  input,
                  AbortSignal.any([
                    controller.signal,
                    AbortSignal.timeout(Math.max(1, Math.min(90000, remaining))),
                  ]),
                  choices,
                )
                const actual = result.usage
                j.reserved -= estimate
                if (
                  Number.isSafeInteger(actual?.prompt_tokens) &&
                  Number.isSafeInteger(actual?.completion_tokens) &&
                  actual.prompt_tokens >= 0 &&
                  actual.completion_tokens >= 0
                ) {
                  j.input += actual.prompt_tokens
                  j.output += actual.completion_tokens
                } else {
                  j.estimated = true
                  j.input += estimate - maxOutput
                  j.output += Buffer.byteLength(String(result.text))
                }
                if (closed) return
                settle(j.input + j.output - priorTokens)
                if (usage().used > budget().dailyTokens) fail(409, '知识库每日 Token 预算耗尽')
                guard()
                if (j.input + j.output + j.reserved > Math.min(j.budget.tokens, cap.tokens))
                  fail(409, 'Token 预算耗尽')
                verifyCost()
                if (result.truncated) fail(502, '模型输出截断')
                const canonical = choices ? materialize(result.text, choices) : result.text
                const parsed = parseFacts(canonical, batch, !!choices)
                db.prepare('INSERT OR REPLACE INTO steps VALUES(?,?)').run(hash, canonical)
                if (ops.files.status(p.id))
                  db.prepare('INSERT OR IGNORE INTO step_sources VALUES(?,?)').run(p.id, hash)
                collect(parsed)
                success = true
                save('extracting')
              } catch (e) {
                if (
                  i > 0 ||
                  (e.status && !/^模型 HTTP (429|5\d\d)$/.test(e.message)) ||
                  controller.signal.aborted
                )
                  throw e
                await delay(150, undefined, { signal: controller.signal })
              }
            }
          }
          if (scoped && facts.length === before) fail(502, '未提取到有效条目')
        }
      }
      guard()
      save('resolving')
      const rows = snapshot().rows.filter((p) => !p.storage)
      save('planning')
      const result = await plan(rows, ids, facts, Math.min(budget().pages, j.budget.pages))
      guard()
      if (j.previewSignature && j.previewSignature !== digest(JSON.stringify(result.summary)))
        fail(409, '计划发生变化，请重新预览')
      j.plan = result.summary
      save('validating')
      if (j.mode === 'preview') {
        j.previewSignature = digest(JSON.stringify(j.plan))
        save('preview', true)
        return
      }
      if (j.mode === 'retract')
        for (const s of j.sources)
          result.changes.push({ op: 'archive', pageId: s.pageId, expected: s.revision })
      if (!result.changes.length) {
        save('no_change', true)
        return
      }
      if (result.changes.length > Math.min(budget().pages, j.budget.pages)) fail(409, '超出页面预算')
      save('committing')
      ops.apply(
        {
          changes: result.changes,
          evidence: [...refs, ...facts.map((f) => f.ref)],
          reason: j.reason,
          idempotencyKey: 'job:' + j.id,
        },
        actor,
        {
          guard,
          metadata: result.metadata,
          finish: (r) => {
            j.operationId = r.operationId
            save('completed', true)
          },
        },
      )
    } catch (e) {
      if (!closed && !controller.signal.aborted) {
        j.error = e.status ? e.message : '本地推理或存储失败，请检查后重试'
        try {
          save(e.status ? 'blocked' : 'failed', true)
        } catch {
          /* stale lease */
        }
      }
    }
  }
  function close() {
    for (const [id, { controller: c, lease }] of active) {
      c.abort()
      const row = db.prepare('SELECT data FROM jobs WHERE id=? AND lease=?').get(id, lease)
      if (row) {
        const j = JSON.parse(row.data)
        if (!terminal.includes(j.state) && j.state !== 'preview')
          db.prepare('UPDATE jobs SET lease=NULL,data=? WHERE id=?').run(
            JSON.stringify({ ...j, state: 'interrupted' }),
            id,
          )
      }
    }
    closed = true
  }
  return { start, cancel, resume, read, list, budget, usage, close }
}
