import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PersistentTranscriber } from './persistent-transcriber.js'
import { MiniMaxSpeechStream, normalizeMiniMaxWsEndpoint } from './minimax-speech-stream.js'

const MAX_AUDIO_BYTES = 10 * 1024 * 1024
const MAX_TTS_AUDIO_BYTES = 20 * 1024 * 1024
const MAX_TEXT_CHARS = 3000
const DEFAULT_MINIMAX_BASE = 'https://api.minimaxi.com/v1'
const DEFAULT_MINIMAX_MODEL = 'speech-2.8-hd'
const DEFAULT_MINIMAX_VOICE = 'kaltsit_esperanta_cn_20260720'

export function normalizeTranscriptionText(value) {
  return String(value || '').trim()
    .replaceAll('开尔西', '凯尔希')
    .replaceAll('开尔希', '凯尔希')
}

export function inferSpeechProsody(value) {
  const text = String(value || '').replace(/\s+/g, '')
  if (/警告|危险|立刻停下|立即停止|危及|严重错误|绝对不可以/.test(text)) return { emotion: 'angry', speed: 0.94, pitch: -2, vol: 1.08 }
  if (/很遗憾|已经离开|没能救|失去|牺牲|去世/.test(text)) return { emotion: 'sad', speed: 0.9, pitch: -2, vol: 0.96 }
  if (/很高兴|平安回来|太好了|值得庆祝|做得很好|我为你高兴/.test(text)) return { emotion: 'happy', speed: 1, pitch: 1, vol: 1.03 }
  if (/辛苦了|先休息|别怕|我会留在这里|慢慢来|不用勉强/.test(text)) return { emotion: 'auto', speed: 0.93, pitch: -1, vol: 0.99 }
  if (/真的吗|竟然|居然|没想到|怎么会/.test(text)) return { emotion: 'auto', speed: 0.99, pitch: 1, vol: 1.01 }
  return { emotion: 'auto', speed: 0.97, pitch: 0, vol: 1 }
}

export function isCompleteTranscriptionModel(modelPath, stat = statSync) {
  try {
    const config = stat(join(modelPath, 'config.json'))
    const binary = stat(join(modelPath, 'model.bin'))
    return config.isFile() && binary.isFile() && binary.size >= 1_000_000
  } catch {
    return false
  }
}

export function selectTranscriptionModel(modelDir, stat = statSync) {
  if (isCompleteTranscriptionModel(join(modelDir, 'small'), stat)) return 'small'
  if (isCompleteTranscriptionModel(join(modelDir, 'base'), stat)) return 'base'
  return null
}

export function extensionForMime(mime = '') {
  const value = String(mime).toLowerCase()
  if (value.includes('ogg')) return '.ogg'
  if (value.includes('wav')) return '.wav'
  if (value.includes('mp4') || value.includes('m4a')) return '.m4a'
  return '.webm'
}

export function validateAudioPayload(value) {
  const buffer = Buffer.isBuffer(value) ? value : Buffer.from(value || [])
  if (!buffer.length) throw new Error('Audio payload is empty')
  if (buffer.length > MAX_AUDIO_BYTES) throw new Error('Audio payload is too large')
  return buffer
}

export function resolveVoiceTools({ localAppData = process.env.LOCALAPPDATA || '', existsSync: fileExists = existsSync } = {}) {
  const scripts = join(localAppData, 'hermes', 'hermes-agent', 'venv', 'Scripts')
  const pythonCandidate = join(scripts, 'python.exe')
  const edgeCandidate = join(scripts, 'edge-tts.exe')
  return {
    python: fileExists(pythonCandidate) ? pythonCandidate : 'python',
    edgeTts: fileExists(edgeCandidate) ? edgeCandidate : 'edge-tts'
  }
}

function normalizeMiniMaxEndpoint(baseUrl = DEFAULT_MINIMAX_BASE) {
  const value = String(baseUrl || DEFAULT_MINIMAX_BASE).trim().replace(/\/+$/, '')
  if (/\/t2a_v2$/i.test(value)) return value
  return `${value}/t2a_v2`
}

export function minimaxConfigFromEnv(env = {}) {
  const apiKey = String(env.MINIMAX_CN_API_KEY || env.MINIMAX_API_KEY || '').trim()
  return {
    configured: Boolean(apiKey),
    apiKey,
    endpoint: normalizeMiniMaxEndpoint(env.MINIMAX_TTS_BASE_URL || env.MINIMAX_BASE_URL),
    wsEndpoint: normalizeMiniMaxWsEndpoint(env.MINIMAX_TTS_BASE_URL || env.MINIMAX_BASE_URL),
    model: String(env.MINIMAX_TTS_MODEL || DEFAULT_MINIMAX_MODEL).trim(),
    realtimeModel: String(env.MINIMAX_TTS_REALTIME_MODEL || 'speech-2.8-turbo').trim(),
    voiceId: String(env.MINIMAX_TTS_VOICE_ID || DEFAULT_MINIMAX_VOICE).trim(),
    emotion: String(env.MINIMAX_TTS_EMOTION || 'auto').trim()
  }
}

function runProcess(command, args, { env = process.env, timeoutMs = 180_000, spawnImpl = spawn } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawnImpl(command, args, { env, windowsHide: true })
    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = callback => value => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      callback(value)
    }
    const timer = setTimeout(() => {
      child.kill()
      finish(reject)(new Error('Voice backend timed out'))
    }, timeoutMs)
    child.stdout?.on('data', chunk => { stdout = (stdout + chunk).slice(-64_000) })
    child.stderr?.on('data', chunk => { stderr = (stderr + chunk).slice(-64_000) })
    child.on('error', finish(reject))
    child.on('close', finish(code => {
      if (code === 0) resolve({ stdout, stderr })
      else reject(new Error((stderr || stdout || `Voice backend exited with ${code}`).trim().slice(0, 600)))
    }))
  })
}

function decodeMiniMaxAudio(value) {
  const encoded = String(value || '').trim()
  if (!encoded) throw new Error('MiniMax returned no audio')
  const isHex = encoded.length % 2 === 0 && /^[0-9a-f]+$/i.test(encoded)
  const buffer = Buffer.from(encoded, isHex ? 'hex' : 'base64')
  if (!buffer.length || buffer.length > MAX_TTS_AUDIO_BYTES) throw new Error('MiniMax returned invalid audio')
  return buffer
}

export class VoiceBackend {
  constructor({
    userData,
    root,
    localAppData,
    spawnImpl = spawn,
    fetchImpl = globalThis.fetch,
    env = process.env,
    edgeSynthesizer = null,
    WebSocketImpl
  } = {}) {
    this.userData = userData
    this.root = root
    this.spawnImpl = spawnImpl
    this.fetchImpl = fetchImpl
    this.env = env
    this.edgeSynthesizer = edgeSynthesizer
    this.tools = resolveVoiceTools({ localAppData })
    this.minimax = minimaxConfigFromEnv(env)
    this.minimaxStream = new MiniMaxSpeechStream({
      apiKey: this.minimax.apiKey,
      endpoint: this.minimax.wsEndpoint,
      model: this.minimax.realtimeModel,
      voiceId: this.minimax.voiceId,
      emotion: this.minimax.emotion,
      ...(WebSocketImpl ? { WebSocketImpl } : {})
    })
    this.tempDir = join(userData, 'voice')
    this.modelDir = join(root, 'models', 'faster-whisper')
    this.transcribeScript = join(root, 'scripts', 'transcribe_audio.py')
    this.transcribeWorkerScript = join(root, 'scripts', 'transcribe_worker.py')
    this.asrModel = selectTranscriptionModel(this.modelDir)
    this.transcriber = this.asrModel ? new PersistentTranscriber({
      python: this.tools.python,
      script: this.transcribeWorkerScript,
      modelDir: this.modelDir,
      model: this.asrModel,
      spawnImpl,
      env: { ...process.env, PYTHONPATH: '', HF_ENDPOINT: env.HF_ENDPOINT || 'https://hf-mirror.com' }
    }) : null
  }

  capabilities() {
    const asr = Boolean(this.asrModel && existsSync(this.tools.python) && existsSync(this.transcribeWorkerScript))
    const edgeAvailable = Boolean(this.edgeSynthesizer) || existsSync(this.tools.edgeTts)
    const ttsEngine = this.minimax.configured ? `MiniMax ${this.minimax.model}` : 'Edge TTS'
    return {
      asr,
      tts: this.minimax.configured || edgeAvailable,
      engine: `faster-whisper + ${ttsEngine}`,
      asrEngine: this.asrModel ? `faster-whisper-${this.asrModel}` : null,
      ttsEngine: this.minimax.configured ? `minimax-${this.minimax.model}` : 'edge-tts',
      realtimeTts: this.minimax.configured,
      realtimeTtsEngine: this.minimax.configured ? `minimax-${this.minimax.realtimeModel}-websocket` : null,
      voiceId: this.minimax.configured ? this.minimax.voiceId : 'zh-CN-XiaoxiaoNeural',
      fallbackTts: edgeAvailable ? 'edge-tts' : null
    }
  }

  async transcribe(value, mimeType = 'audio/webm') {
    if (!this.transcriber) throw new Error('本地语音模型不完整，请重新安装语音模型')
    const buffer = validateAudioPayload(value)
    await mkdir(this.tempDir, { recursive: true })
    const audioPath = join(this.tempDir, `${randomUUID()}${extensionForMime(mimeType)}`)
    await writeFile(audioPath, buffer)
    try {
      const payload = await this.transcriber.transcribe(audioPath, 'zh')
      const text = normalizeTranscriptionText(payload.text)
      if (!text) throw new Error(payload.error || '没有识别到有效语音')
      return { text, language: payload.language || 'zh', duration: Number(payload.duration) || 0 }
    } finally {
      await unlink(audioPath).catch(() => {})
    }
  }

  warmup() {
    return this.transcriber ? this.transcriber.start() : Promise.resolve(false)
  }

  dispose() {
    this.transcriber?.dispose()
  }

  streamSynthesize(text, handlers = {}) {
    if (!this.minimax.configured) throw new Error('MiniMax streaming TTS is not configured')
    return this.minimaxStream.start(text, { ...handlers, ...inferSpeechProsody(text) })
  }

  async synthesize(text) {
    const value = String(text || '').trim().slice(0, MAX_TEXT_CHARS)
    if (!value) throw new Error('TTS text is empty')
    await mkdir(this.tempDir, { recursive: true })
    if (this.minimax.configured) {
      try {
        return await this.synthesizeMiniMax(value, inferSpeechProsody(value))
      } catch (error) {
        if (!this.edgeSynthesizer && !existsSync(this.tools.edgeTts)) throw error
        const fallback = await this.synthesizeEdge(value)
        return { ...fallback, fallbackFrom: 'minimax' }
      }
    }
    return this.synthesizeEdge(value)
  }

  async synthesizeMiniMax(text, prosody = inferSpeechProsody(text)) {
    if (typeof this.fetchImpl !== 'function') throw new Error('MiniMax transport is unavailable')
    const digest = createHash('sha256')
      .update(`${this.minimax.model}\0${this.minimax.voiceId}\0${JSON.stringify(prosody)}\0${text}`)
      .digest('hex').slice(0, 24)
    const output = join(this.tempDir, `minimax-${digest}.mp3`)
    try {
      await readFile(output)
    } catch {
      const voiceSetting = {
        voice_id: this.minimax.voiceId,
        speed: prosody.speed,
        vol: prosody.vol,
        pitch: prosody.pitch
      }
      if (prosody.emotion && prosody.emotion !== 'auto') voiceSetting.emotion = prosody.emotion
      const response = await this.fetchImpl(this.minimax.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.minimax.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: this.minimax.model,
          text,
          stream: false,
          voice_setting: voiceSetting,
          audio_setting: { sample_rate: 32000, bitrate: 128000, format: 'mp3', channel: 1 }
        }),
        signal: AbortSignal.timeout(90_000)
      })
      let payload
      try {
        payload = await response.json()
      } catch {
        throw new Error(`MiniMax TTS returned HTTP ${response.status}`)
      }
      const providerCode = Number(payload?.base_resp?.status_code || 0)
      if (!response.ok || providerCode !== 0) {
        const message = String(payload?.base_resp?.status_msg || `HTTP ${response.status}`).slice(0, 160)
        throw new Error(`MiniMax TTS failed: ${message}`)
      }
      await writeFile(output, decodeMiniMaxAudio(payload?.data?.audio))
    }
    return {
      url: pathToFileURL(output).href,
      engine: `minimax-${this.minimax.model}`,
      voiceId: this.minimax.voiceId
    }
  }

  async synthesizeEdge(text) {
    const digest = createHash('sha256').update(`edge\0${text}`).digest('hex').slice(0, 20)
    const output = join(this.tempDir, `edge-${digest}.mp3`)
    try {
      await readFile(output)
    } catch {
      if (this.edgeSynthesizer) {
        await this.edgeSynthesizer(text, output)
      } else {
        await runProcess(this.tools.edgeTts, [
          '--voice', 'zh-CN-XiaoxiaoNeural',
          '--rate=-3%',
          '--pitch=-8Hz',
          '--text', text,
          '--write-media', output
        ], { timeoutMs: 60_000, spawnImpl: this.spawnImpl })
      }
    }
    return { url: pathToFileURL(output).href, engine: 'edge-tts', voiceId: 'zh-CN-XiaoxiaoNeural' }
  }
}
