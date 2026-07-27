const FIRST = Object.freeze({ 'chat.completed': 'first-chat', 'voice.completed': 'first-voice', 'date.completed': 'first-date', 'gift.received': 'first-gift', 'touch.accepted': 'first-touch', 'conflict.explicit': 'first-conflict', 'conflict.repaired': 'first-repair' })
const COUNTERS = Object.freeze({ chat: [10, 50, 100, 500], days: [7, 30, 100], hours: [10, 50, 100] })
const milestone = (id, kind) => ({ id, kind, title: id.replaceAll('-', ' '), reward: { journal: true, timeline: true, animation: 'proactive' } })

export function detectMilestones({ state = {}, event = {}, counters = {} } = {}) {
  const unlocked = new Set(Array.isArray(state.unlocked) ? state.unlocked : [])
  const found = []
  const add = (id, kind) => { if (id && !unlocked.has(id) && !found.some(item => item.id === id)) found.push(milestone(id, kind)) }
  add(FIRST[event.type], 'first')
  if (event.type === 'relationship.stage' && event.metadata?.to) add(`relationship-${event.metadata.to}`, 'relationship')
  for (const [key, thresholds] of Object.entries(COUNTERS)) {
    for (const threshold of thresholds) if (Number(counters[key] || 0) >= threshold) add(`${key === 'chat' ? 'chat-count' : key === 'days' ? 'consecutive-days' : 'together-hours'}-${threshold}`, 'cumulative')
  }
  const at = new Date(event.timestamp || Date.now())
  if (at.getHours() >= 2 && at.getHours() < 5) add('late-night-companion', 'hidden')
  if (/晚安/.test(String(event.metadata?.text || ''))) add('first-goodnight', 'hidden')
  return found
}
