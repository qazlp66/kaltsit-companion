import { host } from '@hermes/plugin-sdk'

const ID = 'kaltsit-companion-bridge'
const SYNC_INTERVAL = 5000

function mapHermesEvent(raw) {
  const source = String(raw?.type || '').toLowerCase()
  let type = null
  if (source.includes('tool')) type = source.includes('complete') || source.includes('done') || source.includes('result') ? 'tool.completed' : 'tool.started'
  else if (source.includes('error') || source.includes('fail')) type = 'response.error'
  else if (source.includes('complete') || source.includes('final') || source.includes('done')) type = 'response.completed'
  else if (source.includes('reason') || source.includes('think')) type = 'agent.reasoning'
  else if (source.includes('session') && source.includes('start')) type = 'session.started'
  if (!type) return null
  const event = { type, eventId: String(raw?.eventId || raw?.id || `${source}:${Date.now()}`).slice(0, 120), timestamp: Date.now() }
  const model = host.state.model.get()
  const gateway = host.state.gateway.get()
  if (model) event.model = String(model).slice(0, 80)
  if (gateway) event.gateway = String(gateway).slice(0, 80)
  if (Number.isFinite(raw?.durationMs)) event.durationMs = Math.max(0, Math.round(raw.durationMs))
  if (source.includes('tool')) event.tool = String(raw?.toolName || raw?.tool || 'tool').slice(0, 80)
  return event
}

export default {
  id: ID,
  name: 'Kaltsit Companion Bridge',
  description: 'Forwards privacy-minimized Hermes task events to every running companion profile.',
  register(ctx) {
    const connections = new Map()
    let syncTimer = 0
    let disposed = false

    const closeConnection = id => {
      const record = connections.get(id)
      if (!record) return
      window.clearInterval(record.heartbeat)
      if (record.socket) {
        record.socket.onopen = record.socket.onmessage = record.socket.onclose = record.socket.onerror = null
        try { record.socket.close() } catch {}
      }
      connections.delete(id)
    }

    const connect = descriptor => {
      const id = String(descriptor.id || `bridge-${descriptor.port}`)
      const signature = `${descriptor.host}:${descriptor.port}:${descriptor.token}`
      const existing = connections.get(id)
      if (existing?.signature === signature && existing.socket?.readyState <= WebSocket.OPEN) return
      closeConnection(id)
      const record = { id, signature, socket: null, authenticated: false, heartbeat: 0 }
      const socket = new WebSocket(`ws://${descriptor.host}:${descriptor.port}`)
      record.socket = socket
      connections.set(id, record)
      socket.onopen = () => socket.send(JSON.stringify({ type: 'hello', protocol: 1, token: descriptor.token }))
      socket.onmessage = event => {
        try {
          const message = JSON.parse(event.data)
          if (message.type !== 'welcome' || message.protocol !== 1) return
          record.authenticated = true
          record.heartbeat = window.setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'heartbeat', timestamp: Date.now() }))
          }, 15000)
        } catch {}
      }
      socket.onclose = () => closeConnection(id)
      socket.onerror = () => socket.close()
    }

    const sync = async () => {
      if (disposed) return
      try {
        const result = await ctx.rest('/bridge-info', { timeoutMs: 3000 })
        const descriptors = Array.isArray(result?.descriptors) ? result.descriptors : []
        const active = new Set(descriptors.map(item => String(item.id || `bridge-${item.port}`)))
        for (const id of connections.keys()) if (!active.has(id)) closeConnection(id)
        for (const descriptor of descriptors) {
          if (descriptor?.protocol === 1 && descriptor?.host === '127.0.0.1') connect(descriptor)
        }
      } catch {}
    }

    const stopEvents = host.onEvent('*', raw => {
      const event = mapHermesEvent(raw)
      if (!event) return
      const payload = JSON.stringify({ type: 'event', event })
      for (const record of connections.values()) {
        if (record.authenticated && record.socket?.readyState === WebSocket.OPEN) record.socket.send(payload)
      }
    })

    void sync()
    syncTimer = window.setInterval(() => { void sync() }, SYNC_INTERVAL)
    return () => {
      disposed = true
      stopEvents()
      window.clearInterval(syncTimer)
      for (const id of [...connections.keys()]) closeConnection(id)
    }
  }
}
