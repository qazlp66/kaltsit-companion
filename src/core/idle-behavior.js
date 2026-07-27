const BEHAVIORS = Object.freeze({
  dozing: { id: 'dozing', durationMs: 60_000, motion: 'idle-dozing' },
  reading: { id: 'reading', durationMs: 90_000, motion: 'idle-reading' },
  stretching: { id: 'stretching', durationMs: 35_000, motion: 'idle-stretching' },
  headTilt: { id: 'headTilt', durationMs: 30_000, motion: 'idle-head-tilt' },
  hairTouch: { id: 'hairTouch', durationMs: 45_000, motion: 'idle-hair-touch' },
  humming: { id: 'humming', durationMs: 50_000, motion: 'idle-humming' },
  daydreaming: { id: 'daydreaming', durationMs: 70_000, motion: 'idle-daydreaming' },
  deskOrganize: { id: 'deskOrganize', durationMs: 60_000, motion: 'idle-organize' }
})

export const IDLE_BEHAVIORS = Object.freeze(Object.keys(BEHAVIORS))
export function chooseIdleBehavior({ emotion = {}, timeContext = {}, life = {} } = {}) {
  if (Number(emotion.fatigue) > 70 && ['night', 'lateNight'].includes(timeContext.timeOfDay)) return BEHAVIORS.dozing
  if (Number(emotion.valence) > 70 && ['evening', 'night'].includes(timeContext.timeOfDay)) return BEHAVIORS.humming
  if (life.activity === 'reading') return BEHAVIORS.reading
  if (life.activity === 'organizing') return BEHAVIORS.deskOrganize
  if (Number(emotion.valence) < 40) return BEHAVIORS.hairTouch
  if (Number(emotion.arousal) < 30) return BEHAVIORS.daydreaming
  if (timeContext.timeOfDay === 'afternoon') return BEHAVIORS.stretching
  return BEHAVIORS.headTilt
}
