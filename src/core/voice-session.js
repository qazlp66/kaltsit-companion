export const initialVoiceSession = Object.freeze({
  phase: 'idle',
  active: false,
  transcript: '',
  response: '',
  turn: 0,
  error: null,
  interruptSpeech: false
})

export function reduceVoiceSession(current = initialVoiceSession, event = {}) {
  const state = { ...initialVoiceSession, ...current, interruptSpeech: false }
  switch (event.type) {
    case 'start':
      return { ...state, phase: 'listening', active: true, error: null }
    case 'transcript.interim':
      return { ...state, transcript: String(event.text || '') }
    case 'transcript.final': {
      const transcript = String(event.text || '').trim()
      if (!transcript) return state
      return { ...state, phase: 'thinking', active: true, transcript, response: '', turn: state.turn + 1, error: null }
    }
    case 'response.ready':
      return { ...state, phase: 'speaking', active: true, response: String(event.text || ''), error: null }
    case 'speech.ended':
      return state.active
        ? { ...state, phase: 'listening', transcript: '', response: '', error: null }
        : { ...state, phase: 'idle', transcript: '', response: '' }
    case 'barge-in':
      return { ...state, phase: 'listening', active: true, transcript: '', response: '', interruptSpeech: true, error: null }
    case 'error':
      return { ...state, phase: 'error', active: false, error: String(event.message || 'voice session error'), interruptSpeech: true }
    case 'stop':
      return { ...initialVoiceSession, interruptSpeech: true }
    default:
      return state
  }
}
