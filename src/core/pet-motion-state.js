export const PET_MOTIONS = Object.freeze(['idle', 'listening', 'thinking', 'speaking', 'proactive', 'touch', 'feed', 'error'])

const eventMotion = Object.freeze({
  'voice.listening': 'listening',
  'voice.thinking': 'thinking',
  'voice.speaking': 'speaking',
  'proactive.start': 'proactive',
  'interaction.touch': 'touch',
  'interaction.feed': 'feed',
  'motion.error': 'error',
  'motion.reset': 'idle'
})
const priority = Object.freeze({ idle: 0, touch: 1, feed: 1, proactive: 2, listening: 3, thinking: 4, speaking: 5, error: 6 })

export function createPetMotionState() { return { current: 'idle', previous: null } }
export function reducePetMotion(state = createPetMotionState(), event = {}) {
  const next = eventMotion[event.type]
  if (!next) return state
  if (next === 'idle') return { current: 'idle', previous: state.current || null }
  const current = PET_MOTIONS.includes(state.current) ? state.current : 'idle'
  if (priority[next] < priority[current] && !event.force) return state
  return { current: next, previous: current }
}
