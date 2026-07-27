const time = value => {
  const parsed = new Date(value).getTime()
  return Number.isFinite(parsed) ? parsed : 0
}

function newest(values = []) {
  return [...(Array.isArray(values) ? values : [])].filter(Boolean).sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))[0]
}

export function chooseReunion(input = {}) {
  const cycleId = String(input.cycleId || '').trim()
  if (!cycleId || (Array.isArray(input.handledCycleIds) && input.handledCycleIds.includes(cycleId))) return null
  const start = time(input.offlineSince)
  const end = time(input.now || new Date())
  if (!start || !end || end <= start) return null
  const hours = (end - start) / 3_600_000
  const level = hours < 3 ? 'brief' : hours < 24 ? 'warm' : 'long'
  const source = newest(input.openTopics) || newest(input.sharedPlans) || newest(input.lifeFragments)
  const topic = String(source?.title || source?.summary || '').slice(0, 160) || null
  const opening = level === 'brief'
    ? '你回来了。我们继续刚才的事。'
    : level === 'warm' ? '欢迎回来。我有点想你，也记得我们还没说完。' : '好久不见。我很想你。先不急，我们从你愿意说的地方继续。'
  return { cycleId, level, offlineHours: Number(hours.toFixed(2)), opening, topic, source: source?.title ? (input.openTopics?.includes(source) ? 'open-topic' : 'shared-plan') : source ? 'simulated-life' : 'none' }
}
