import { host } from '@hermes/plugin-sdk'

const ID = 'kaltsit-companion-bridge'
const RETRY_DELAYS = [2000, 5000, 10000, 30000]

function mapHermesEvent(raw) {
  const source = String(raw?.type || '').toLowerCase()
  let type = null
  if (source.includes('tool')) {
    type = source.includes('complete') || source.includes('done') || source.includes('result')
      ? 'tool.completed'
      : 'tool.started'
  } else if (source.includes('error') || source.includes('fail')) {
    type = 'response.error'
  } else if (source.includes('complete') || source.includes('final') || source.includes('done')) {
    type = 'response.completed'
  } else if (source.includes('reason') || source.includes('think')) {
    type = 'agent.reasoning'
  } else if (source.includes('session') && source.includes('start')) {
    type = 'session.started'
  }
  if (!type) return null
  const event = {
    type,
    eventId: String(raw?.eventId || raw?.id || `${source}:${Date.now()}`).slice(0, 120),
    timestamp: Date.now()
  }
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
  description: 'Forwards privacy-minimized Hermes task events to the standalone companion.',
  register(ctx) {
    let socket = null
    let retryTimer = 0
    let heartbeatTimer = 0
    let retryIndex = 0
    let authenticated = false
    let disposed = false

    const clearSocket = () => {
      authenticated = false
      window.clearInterval(heartbeatTimer)
      heartbeatTimer = 0
      if (socket) {
        socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null
        try { socket.close() } catch {}
      }
      socket = null
    }

    const scheduleReconnect = () => {
      if (disposed || retryTimer) return
      const delay = RETRY_DELAYS[Math.min(retryIndex, RETRY_DELAYS.length - 1)]
      retryIndex += 1
      retryTimer = window.setTimeout(() => {
        retryTimer = 0
        void connect()
      }, delay)
    }

    const connect = async () => {
      if (disposed) return
      clearSocket()
      try {
        const descriptor = await ctx.rest('/bridge-info', { timeoutMs: 3000 })
        if (!descriptor?.running || descriptor.protocol !== 1) {
          scheduleReconnect()
          return
        }
        socket = new WebSocket(`ws://${descriptor.host}:${descriptor.port}`)
        socket.onopen = () => socket.send(JSON.stringify({ type: 'hello', protocol: 1, token: descriptor.token }))
        socket.onmessage = event => {
          try {
            const message = JSON.parse(event.data)
            if (message.type !== 'welcome' || message.protocol !== 1) return
            authenticated = true
            retryIndex = 0
            heartbeatTimer = window.setInterval(() => {
              if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'heartbeat', timestamp: Date.now() }))
            }, 15000)
          } catch {}
        }
        socket.onclose = () => {
          clearSocket()
          scheduleReconnect()
        }
        socket.onerror = () => socket?.close()
      } catch {
        scheduleReconnect()
      }
    }

    const stopEvents = host.onEvent('*', raw => {
      if (!authenticated || socket?.readyState !== WebSocket.OPEN) return
      const event = mapHermesEvent(raw)
      if (event) socket.send(JSON.stringify({ type: 'event', event }))
    })

    void connect()
    return () => {
      disposed = true
      stopEvents()
      window.clearTimeout(retryTimer)
      clearSocket()
    }
  }
}
