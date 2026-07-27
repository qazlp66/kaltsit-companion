const HOUR = 3_600_000
const DAY = 24 * HOUR
const JOURNAL_TYPES = new Set(['fragment', 'reflection', 'night-review', 'emotional-processing', 'milestone-mark'])
const SHARED_EVENT_TYPES = new Set(['date.completed', 'task.completed', 'intimacy.accepted', 'gift.received', 'shared.event'])
const MILESTONE_TYPES = new Set(['relationship.stage', 'relationship.stage.changed', 'anniversary.reached', 'milestone.reached', 'shared.anniversary'])
const FEEDBACK = Object.freeze({
  fragment: {},
  reflection: { valence: 1, security: 2 },
  'night-review': { valence: 2, arousal: -1, security: 1, fatigue: 3 },
  'emotional-processing': { arousal: -3, security: 3, fatigue: 2 },
  'milestone-mark': { valence: 3, arousal: 1, security: 2 }
})

const timestamp = value => {
  const result = new Date(value).getTime()
  return Number.isFinite(result) ? result : 0
}
const localHour = value => new Date(value).getHours()
const within = (entry, now, duration) => now.getTime() - timestamp(entry.createdAt) < duration
const hasTypeWithin = (entries, type, now, duration = DAY) => entries.some(entry => entry.type === type && within(entry, now, duration))
const usedSource = (entries, id) => entries.some(entry => Array.isArray(entry.sourceRefs) && entry.sourceRefs.includes(id))
const sourceTime = event => timestamp(event.timestamp || event.occurredAt || event.createdAt)
const promptContext = event => String(event?.summary || event?.title || event?.type || '').slice(0, 500)

export function chooseJournalTrigger(input = {}) {
  const now = new Date(input.now || Date.now())
  const existingEntries = Array.isArray(input.existingEntries) ? input.existingEntries : []
  const recentEvents = Array.isArray(input.recentEvents) ? input.recentEvents : []
  if (existingEntries.filter(entry => within(entry, now, DAY)).length >= 3) return null

  const milestone = recentEvents
    .filter(event => MILESTONE_TYPES.has(event.type) && sourceTime(event) <= now.getTime() && now.getTime() - sourceTime(event) <= DAY && !usedSource(existingEntries, event.id))
    .sort((a, b) => sourceTime(b) - sourceTime(a))[0]
  if (milestone) return { type: 'milestone-mark', urgency: 'high', promptContext: promptContext(milestone), sourceRefs: [milestone.id] }

  const emotion = input.companionState?.emotion || {}
  const extreme = Number(emotion.valence) < 40 || Number(emotion.valence) > 80
  if (extreme && timestamp(emotion.extremeSince) && now.getTime() - timestamp(emotion.extremeSince) >= 4 * HOUR && existingEntries.filter(entry => entry.type === 'emotional-processing' && within(entry, now, 7 * DAY)).length < 2 && !hasTypeWithin(existingEntries, 'emotional-processing', now)) {
    return { type: 'emotional-processing', urgency: 'high', promptContext: `持续情绪值 ${Number(emotion.valence)}`, sourceRefs: [] }
  }

  const reflection = recentEvents
    .filter(event => SHARED_EVENT_TYPES.has(event.type) && now.getTime() - sourceTime(event) >= 2 * HOUR && now.getTime() - sourceTime(event) <= 6 * HOUR && !usedSource(existingEntries, event.id))
    .sort((a, b) => sourceTime(b) - sourceTime(a))[0]
  if (reflection && !hasTypeWithin(existingEntries, 'reflection', now)) return { type: 'reflection', urgency: 'normal', promptContext: promptContext(reflection), sourceRefs: [reflection.id] }

  const hour = localHour(now)
  if ((hour >= 22 || hour < 1) && input.interactionToday === true && !hasTypeWithin(existingEntries, 'night-review', now)) {
    return { type: 'night-review', urgency: 'normal', promptContext: '回顾今天发生的互动与当前关系感受。', sourceRefs: [] }
  }

  if (input.lifeFragment && !hasTypeWithin(existingEntries, 'fragment', now)) {
    const independence = Number(input.companionState?.expression?.independence || 50)
    if (!(independence > 70 && Number(input.fragmentSequence || 0) % 2 === 1)) return { type: 'fragment', urgency: 'low', promptContext: promptContext(input.lifeFragment), sourceRefs: [input.lifeFragment.id].filter(Boolean) }
  }
  return null
}

export function applyJournalFeedback(inputEmotion = {}, type = 'fragment') {
  const delta = FEEDBACK[JOURNAL_TYPES.has(type) ? type : 'fragment'] || {}
  return Object.fromEntries(['valence', 'arousal', 'security', 'fatigue'].map(key => [key, Math.max(0, Math.min(100, Number(inputEmotion[key] || 0) + Number(delta[key] || 0)))]))
}
