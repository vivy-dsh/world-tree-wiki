import { isAbsolute } from 'node:path'
import { resolveSubject } from './shared/subject.mjs'
import { createWikiHost } from './wiki/host.mjs'
import { registerWikiHttp } from './http.mjs'

export function attachVault(ctx) {
  const home = process.env.DSH_HOME
  if (!home || !isAbsolute(home)) throw Error('Wiki requires an absolute DSH_HOME')
  const service = { subject: () => resolveSubject({ env: process.env, webServer: ctx.webServer }) }
  const wiki = createWikiHost({ ctx, service, home })
  ctx.on('llm/stream', wiki.stream, { prepend: true })
  const dispose = registerWikiHttp(ctx, wiki)
  ctx.inject(['tools'], child => child.tools.include(wiki.tools))
  ctx.inject(['systemPrompt'], child => child.systemPrompt.section({
    name: 'wiki:policy', order: 511,
    text: ({ agent }) => agent && agent.session?.header?.agentPreset !== 'dsh-superagent-worker' ? wiki.hint(agent) : '',
  }))
  ctx.effect(() => () => {
    dispose()
    wiki.close()
  }, 'dsh-wiki: close vault')
}
