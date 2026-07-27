export const PET_MOTIONS = Object.freeze(['idle', 'idle-dozing', 'idle-reading', 'idle-stretching', 'idle-head-tilt', 'idle-hair-touch', 'idle-humming', 'idle-daydreaming', 'idle-organize', 'listening', 'thinking', 'tool', 'speaking', 'proactive', 'touch', 'feed', 'error'])

const eventMotion = Object.freeze({
  'voice.listening': 'listening',
  'voice.thinking': 'thinking',
  'tool.running': 'tool',
  'voice.speaking': 'speaking',
  'proactive.start': 'proactive',
  'interaction.touch': 'touch',
  'interaction.feed': 'feed',
  'motion.error': 'error',
  'motion.reset': 'idle'
})
const priority = Object.freeze({ idle: 0, touch: 1, feed: 1, proactive: 2, listening: 3, thinking: 4, tool: 5, speaking: 6, error: 7 })

export function createPetMotionState() { return { current: 'idle', previous: null } }
export function reducePetMotion(state = createPetMotionState(), event = {}) {
  const next = event.type === 'idle.behavior' && PET_MOTIONS.includes(event.motion) ? event.motion : event.type === 'companion.soft' ? 'proactive' : eventMotion[event.type]
  if (!next) return state
  if (next === 'idle') return { current: 'idle', previous: state.current || null }
  const current = PET_MOTIONS.includes(state.current) ? state.current : 'idle'
  const rank = value => value.startsWith('idle-') ? 0 : priority[value] ?? 0
  if (rank(next) < rank(current) && !event.force) return state
  return { current: next, previous: current }
}
