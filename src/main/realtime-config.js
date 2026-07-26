const DEFAULT_MODEL = 'gpt-realtime-2.1-mini'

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
  transcriptionModel = 'gpt-4o-transcribe'
} = {}) {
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
            threshold: 0.62,
            prefix_padding_ms: 500,
            silence_duration_ms: 800,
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
