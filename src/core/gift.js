const SOURCES = Object.freeze(['user', 'kaltsit', 'shared-event'])
const text = (value, limit) => String(value || '').trim().slice(0, limit)

export function normalizeGift(input = {}) {
  const received = new Date(input.firstReceivedAt || Date.now())
  return {
    name: text(input.name, 120),
    source: SOURCES.includes(input.source) ? input.source : 'user',
    meaning: text(input.meaning, 500),
    message: text(input.message, 500),
    firstReceivedAt: Number.isFinite(received.getTime()) ? received.toISOString() : new Date().toISOString(),
    linkedEventId: input.linkedEventId ? text(input.linkedEventId, 120) : null,
    preferenceMatch: Math.max(0, Math.min(1, Number(input.preferenceMatch) || 0)),
    displaySlot: input.displaySlot ? text(input.displaySlot, 80) : null,
    useContext: input.useContext ? text(input.useContext, 200) : null
  }
}
