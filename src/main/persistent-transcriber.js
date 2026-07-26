import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { StringDecoder } from 'node:string_decoder'

export class PersistentTranscriber {
  constructor({ python, script, modelDir, model = 'base', spawnImpl = spawn, env = process.env, startupTimeoutMs = 120_000, turnTimeoutMs = 60_000 } = {}) {
    this.python = python
    this.script = script
    this.modelDir = modelDir
    this.model = model
    this.spawnImpl = spawnImpl
    this.env = env
    this.startupTimeoutMs = startupTimeoutMs
    this.turnTimeoutMs = turnTimeoutMs
    this.child = null
    this.startPromise = null
    this.buffer = ''
    this.decoder = new StringDecoder('utf8')
    this.pending = new Map()
  }

  async start() {
    if (this.child && !this.child.killed) return true
    if (this.startPromise) return this.startPromise
    this.startPromise = new Promise((resolve, reject) => {
      const child = this.spawnImpl(this.python, ['-u', this.script, '--model-dir', this.modelDir, '--model', this.model], {
        env: this.env,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      })
      this.child = child
      const timer = setTimeout(() => {
        this.dispose()
        reject(new Error('Whisper worker startup timed out'))
      }, this.startupTimeoutMs)
      const settleReady = payload => {
        clearTimeout(timer)
        if (payload.ok) resolve(true)
        else {
          this.dispose()
          reject(new Error(payload.error || 'Whisper worker failed to start'))
        }
      }
      this.readyHandler = settleReady
      child.stdout.on('data', chunk => this.#consume(chunk))
      child.stderr.on('data', () => {})
      child.once('error', error => {
        clearTimeout(timer)
        this.#failAll(error)
        reject(error)
      })
      child.once('exit', code => {
        clearTimeout(timer)
        const error = new Error(`Whisper worker exited with ${code}`)
        this.child = null
        this.startPromise = null
        this.#failAll(error)
      })
    })
    try { return await this.startPromise } catch (error) { this.startPromise = null; throw error }
  }

  #consume(chunk) {
    this.buffer += Buffer.isBuffer(chunk) ? this.decoder.write(chunk) : String(chunk)
    const lines = this.buffer.split(/\r?\n/)
    this.buffer = lines.pop() || ''
    for (const line of lines) {
      if (!line.trim()) continue
      let payload
      try { payload = JSON.parse(line) } catch { continue }
      if (payload.type === 'ready' && this.readyHandler) {
        const handler = this.readyHandler
        this.readyHandler = null
        handler(payload)
        continue
      }
      const pending = this.pending.get(String(payload.id || ''))
      if (!pending) continue
      this.pending.delete(String(payload.id))
      clearTimeout(pending.timer)
      payload.ok ? pending.resolve(payload) : pending.reject(new Error(payload.error || 'Whisper transcription failed'))
    }
  }

  async transcribe(audio, language = 'zh') {
    await this.start()
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error('Whisper transcription timed out'))
      }, this.turnTimeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      this.child.stdin.write(`${JSON.stringify({ id, audio, language })}\n`, error => {
        if (!error) return
        clearTimeout(timer)
        this.pending.delete(id)
        reject(error)
      })
    })
  }

  #failAll(error) {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(error)
    }
    this.pending.clear()
  }

  dispose() {
    const child = this.child
    this.child = null
    this.startPromise = null
    this.readyHandler = null
    this.decoder = new StringDecoder('utf8')
    this.#failAll(new Error('Whisper worker stopped'))
    if (child && !child.killed) child.kill()
  }
}
