// An IM dispatch session and its descendants can relay results to another person.
// Use the host's ownership lookup even for IDs without the standard IM prefix.
export function restrictedMemoryAgent(agent, excludeSubagents = true) {
  const session = agent?.session
  const header = session?.header ?? {}
  const id = session?.id ?? agent?.id
  if ([id, agent?.id, header.parentSession].some(key => /^im-[0-9a-f]{32}$/i.test(key ?? ''))) return true
  if (header.agentPreset === 'dsh-daily-deputy' || String(id ?? '').startsWith('worker-daily-deputy') ||
      String(agent?.id ?? '').startsWith('worker-daily-deputy')) return true
  if (excludeSubagents && (header.origin === 'subagent' || Number(header.delegationDepth ?? 0) > 0)) return true
  try {
    return Boolean(id && agent?.ctx?.get?.('im')?.sessions?.of?.(id))
  } catch { return true }
}

export function localMemoryTool(tool) {
  return { ...tool, async execute(args, exec) {
    if (restrictedMemoryAgent(exec?.agent)) throw Error('MEMORY_LOCAL_ONLY')
    return tool.execute(args, exec)
  } }
}
