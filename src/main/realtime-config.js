const DEFAULT_MODEL = 'gpt-realtime-2.1-mini'

function clamp(value, min, max, fallback) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback
}

export function realtimeCredentialsFromEnv(env = {}) {
  const values = [
    ...String(env.OPENAI_REALTIME_API_KEYS || '').split(','),
    String(env.OPENAI_REALTIME_API_KEY || ''),
    String(env.OPENAI_API_KEY || '')
  ]
  const seen = new Set()
  return values
    .map(value => value.trim())
    .filter(value => value && !seen.has(value) && seen.add(value))
    .map((secret, priority) => ({ secret, priority }))
}

export function buildRealtimeSessionConfig({
  model = DEFAULT_MODEL,
  instructions = '',
  transcriptionModel = 'gpt-4o-transcribe',
  voicePreferences = {}
} = {}) {
  const silenceMs = Math.round(clamp(voicePreferences.silenceMs, 300, 2000, 1100))
  const prerollMs = Math.round(clamp(voicePreferences.prerollMs, 100, 800, 450))
  const noiseGate = clamp(voicePreferences.noiseGate, 0.005, 0.08, 0.018)
  const threshold = Math.round(clamp(0.48 + noiseGate * 5, 0.5, 0.8, 0.57) * 100) / 100
  return {
    type: 'session.update',
    session: {
      type: 'realtime',
      model,
      instructions: String(instructions || ''),
      output_modalities: ['text'],
      audio: {
        input: {
          format: { type: 'audio/pcm', rate: 24000 },
          transcription: {
            model: transcriptionModel,
            language: 'zh',
            prompt: '请准确转写普通话，不补全未说出的内容。专有名词：凯尔希、罗德岛、博士、干员、医疗部。'
          },
          turn_detection: {
            type: 'server_vad',
            threshold,
            prefix_padding_ms: prerollMs,
            silence_duration_ms: silenceMs,
            create_response: true,
            interrupt_response: true
          }
        }
      }
    }
  }
}

export function realtimePublicStatus(env = {}) {
  const total = realtimeCredentialsFromEnv(env).length
  return {
    configured: total > 0,
    model: String(env.OPENAI_REALTIME_MODEL || DEFAULT_MODEL),
    poolSize: total,
    output: 'text',
    tts: 'minimax'
  }
}
