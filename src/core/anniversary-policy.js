const TYPES = new Set(['relationship', 'first-voice', 'first-date', 'user-date', 'shared-milestone'])

export function anniversaryCandidate(event = {}, { existingSourceEventIds = [] } = {}) {
  const id = String(event.id || '').trim()
  if (!id || !TYPES.has(event.type) || existingSourceEventIds.includes(id)) return null
  const occurredAt = new Date(event.occurredAt)
  if (!Number.isFinite(occurredAt.getTime())) return null
  return { title: String(event.title || event.type).slice(0, 160), type: event.type, date: occurredAt.toISOString().slice(0, 10), sourceEventId: id, reminderEnabled: true, lastRecalledAt: null }
}

export function shouldRecallAnniversary(item = {}, { proactiveEnabled = true, now = new Date(), cooldownHours = 72 } = {}) {
  if (!proactiveEnabled || item.reminderEnabled === false) return false
  const previous = new Date(item.lastRecalledAt || 0).getTime()
  const current = new Date(now).getTime()
  const anniversaryDate = String(item.date || '')
  if (/^\d{4}-\d{2}-\d{2}$/.test(anniversaryDate) && new Date(current).toISOString().slice(5, 10) !== anniversaryDate.slice(5, 10)) return false
  return !previous || current - previous >= Math.max(1, Number(cooldownHours) || 72) * 3_600_000
}
