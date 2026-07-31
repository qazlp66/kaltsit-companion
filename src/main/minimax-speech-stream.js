import { WebSocket as DefaultWebSocket } from 'ws'

const MAX_STREAM_TEXT_CHARS = 3000
const STREAM_TIMEOUT_MS = 90_000

export function normalizeMiniMaxWsEndpoint(baseUrl = '') {
  const value = String(baseUrl || 'https://api.minimaxi.com/v1').trim()
  const origin = value.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:').replace(/\/+$/, '').replace(/\/v1$/i, '')
  return `${origin}/ws/v1/t2a_v2`
}

export function miniMaxOptionsForPresentation(presentation = {}) {
  const tts = presentation?.tts || {}
  const emotion = ['happy', 'sad', 'angry', 'fearful', 'surprised', 'calm', 'auto'].includes(tts.emotion) ? tts.emotion : 'auto'
  const speed = Math.max(0.8, Math.min(1.2, Number(tts.speed) || 1))
  const pitch = Math.max(-12, Math.min(12, Number(tts.pitch) || 0))
  const vol = Math.max(0.1, Math.min(10, Number(tts.vol) || 1))
  return { emotion, speed, pitch, vol }
}

export class MiniMaxSpeechStream {
  constructor({ apiKey, endpoint, model = 'speech-2.8-turbo', voiceId, emotion = 'auto', WebSocketImpl = DefaultWebSocket } = {}) {
    this.apiKey = String(apiKey || '')
    this.endpoint = endpoint
    this.model = model
    this.voiceId = voiceId
    this.emotion = emotion
    this.WebSocketImpl = WebSocketImpl
  }

  start(text, { onChunk = () => {}, onEvent = () => {}, emotion = this.emotion, speed = 1, pitch = 0, vol = 1 } = {}) {
    const value = String(text || '').trim().slice(0, MAX_STREAM_TEXT_CHARS)
    if (!value) throw new Error('TTS text is empty')
    if (!this.apiKey) throw new Error('MiniMax TTS is not configured')

    const ws = new this.WebSocketImpl(this.endpoint, { headers: { Authorization: `Bearer ${this.apiKey}` } })
    let settled = false
    let started = false
    let inputSent = false
    let chunkCount = 0
    let byteCount = 0
    let resolveDone
    let rejectDone
    const promise = new Promise((resolve, reject) => { resolveDone = resolve; rejectDone = reject })

    const finish = (error = null) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      try { ws.close() } catch {}
      if (error) rejectDone(error)
      else resolveDone({
        engine: `minimax-${this.model}`,
        voiceId: this.voiceId,
        format: 'pcm_s16le',
        sampleRate: 24000,
        channels: 1,
        chunks: chunkCount,
        bytes: byteCount
      })
    }

    const send = payload => {
      if (ws.readyState !== this.WebSocketImpl.OPEN) return false
      ws.send(JSON.stringify(payload))
      return true
    }

    const sendStart = () => {
      if (started) return
      started = true
      const voiceSetting = { voice_id: this.voiceId, speed, vol, pitch }
      if (emotion && emotion !== 'auto') voiceSetting.emotion = emotion
      send({
        event: 'task_start',
        model: this.model,
        language_boost: 'Chinese',
        voice_setting: voiceSetting,
        audio_setting: { sample_rate: 24000, format: 'pcm', channel: 1 }
      })
    }

    const sendInput = () => {
      if (inputSent) return
      inputSent = true
      send({ event: 'task_continue', text: value })
      send({ event: 'task_finish' })
    }

    ws.on('open', () => onEvent({ type: 'connected' }))
    ws.on('message', raw => {
      let event
      try { event = JSON.parse(raw.toString()) } catch { return }
      const providerCode = Number(event?.base_resp?.status_code || 0)
      if (providerCode !== 0) {
        finish(new Error(`MiniMax streaming TTS failed: ${String(event?.base_resp?.status_msg || providerCode).slice(0, 160)}`))
        return
      }
      const type = String(event?.event || '')
      if (type === 'connected_success') sendStart()
      else if (type === 'task_started') sendInput()
      else if (type === 'task_failed') finish(new Error('MiniMax streaming TTS task failed'))

      const encoded = String(event?.data?.audio || '').trim()
      if (encoded) {
        const isHex = encoded.length % 2 === 0 && /^[0-9a-f]+$/i.test(encoded)
        const chunk = Buffer.from(encoded, isHex ? 'hex' : 'base64')
        if (chunk.length) {
          chunkCount += 1
          byteCount += chunk.length
          onChunk(chunk)
        }
      }
      onEvent({ type: type || 'data', final: Boolean(event?.is_final) })
      if (type === 'task_finished' || event?.is_final === true) finish()
    })
    ws.on('error', error => finish(new Error(`MiniMax streaming TTS connection failed: ${error.message}`)))
    ws.on('close', () => {
      if (!settled) finish(new Error('MiniMax streaming TTS connection closed early'))
    })

    const timeout = setTimeout(() => finish(new Error('MiniMax streaming TTS timed out')), STREAM_TIMEOUT_MS)
    return {
      promise,
      cancel: () => {
        if (settled) return
        try { send({ event: 'task_finish' }) } catch {}
        finish(new DOMException('Speech stream aborted', 'AbortError'))
      }
    }
  }
}
