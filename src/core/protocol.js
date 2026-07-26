export const HERMES_EVENT_TYPES = new Set([
  'hermes.connected',
  'hermes.disconnected',
  'session.started',
  'agent.reasoning',
  'tool.started',
  'tool.completed',
  'response.completed',
  'response.error',
  'heartbeat'
])

const cleanText = (value, max = 80) => typeof value === 'string' ? value.slice(0, max) : undefined
const cleanDuration = value => Number.isFinite(value) ? Math.max(0, Math.round(value)) : undefined

export function normalizeHermesEvent(input) {
  if (!input || typeof input !== 'object' || !HERMES_EVENT_TYPES.has(input.type)) return null
  const output = { type: input.type }
  const model = cleanText(input.model)
  const gateway = cleanText(input.gateway)
  const tool = cleanText(input.tool ?? input.payload?.tool)
  const durationMs = cleanDuration(input.durationMs)
  const eventId = cleanText(input.eventId ?? input.id, 120)
  const timestamp = Number.isFinite(input.timestamp) ? Math.round(input.timestamp) : undefined
  if (model) output.model = model
  if (gateway) output.gateway = gateway
  if (tool) output.tool = tool
  if (durationMs !== undefined) output.durationMs = durationMs
  if (eventId) output.eventId = eventId
  if (timestamp !== undefined) output.timestamp = timestamp
  return output
}

export class EventDeduper {
  constructor(windowMs = 5000) {
    this.windowMs = windowMs
    this.seen = new Map()
  }

  accept(id, now = Date.now()) {
    if (!id) return true
    const last = this.seen.get(id)
    if (last !== undefined && now - last <= this.windowMs) return false
    this.seen.set(id, now)
    for (const [key, timestamp] of this.seen) {
      if (now - timestamp > this.windowMs) this.seen.delete(key)
    }
    return true
  }
}
