import { WebSocketServer } from 'ws'
import { EventDeduper, normalizeHermesEvent } from '../core/protocol.js'

export class HermesBridgeServer {
  constructor({ token, onEvent = () => {}, onConnect = () => {}, onDisconnect = () => {} } = {}) {
    if (!token) throw new Error('Bridge token is required')
    this.token = token
    this.onEvent = onEvent
    this.onConnect = onConnect
    this.onDisconnect = onDisconnect
    this.server = null
    this.heartbeat = null
    this.deduper = new EventDeduper()
    this.authenticatedCount = 0
  }

  start(port = 0) {
    if (this.server) throw new Error('Bridge server already started')
    this.server = new WebSocketServer({ host: '127.0.0.1', port, maxPayload: 64 * 1024 })
    this.server.on('connection', socket => this.#handleConnection(socket))
    this.heartbeat = setInterval(() => {
      for (const socket of this.server?.clients || []) {
        if (socket.isAlive === false) socket.terminate()
        else {
          socket.isAlive = false
          socket.ping()
        }
      }
    }, 10_000)
    this.heartbeat.unref?.()
    return new Promise((resolve, reject) => {
      this.server.once('listening', () => resolve(this.server.address()))
      this.server.once('error', reject)
    })
  }

  #handleConnection(socket) {
    socket.authenticated = false
    socket.isAlive = true
    const authTimeout = setTimeout(() => {
      if (!socket.authenticated) socket.close(4001, 'authentication timeout')
    }, 5_000)
    socket.on('pong', () => { socket.isAlive = true })
    socket.on('message', raw => {
      let message
      try {
        message = JSON.parse(raw.toString())
      } catch {
        socket.close(4002, 'invalid json')
        return
      }
      if (!socket.authenticated) {
        if (message.type !== 'hello' || message.protocol !== 1 || message.token !== this.token) {
          socket.close(4001, 'authentication failed')
          return
        }
        socket.authenticated = true
        this.authenticatedCount += 1
        clearTimeout(authTimeout)
        socket.send(JSON.stringify({ type: 'welcome', protocol: 1 }))
        this.onConnect()
        return
      }
      if (message.type === 'heartbeat') {
        socket.send(JSON.stringify({ type: 'heartbeat', timestamp: Date.now() }))
        return
      }
      if (message.type !== 'event') return
      const event = normalizeHermesEvent(message.event)
      if (!event || !this.deduper.accept(event.eventId)) return
      this.onEvent(event)
    })
    socket.on('close', () => {
      clearTimeout(authTimeout)
      if (socket.authenticated) {
        this.authenticatedCount = Math.max(0, this.authenticatedCount - 1)
        if (this.authenticatedCount === 0) this.onDisconnect()
      }
    })
    socket.on('error', () => {})
  }

  stop() {
    clearInterval(this.heartbeat)
    this.heartbeat = null
    if (!this.server) return Promise.resolve()
    const server = this.server
    this.server = null
    this.authenticatedCount = 0
    for (const socket of server.clients) socket.terminate()
    return new Promise(resolve => server.close(() => resolve()))
  }
}
