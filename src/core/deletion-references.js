const values = items => [...new Set(items.map(value => String(value || '').trim()).filter(Boolean))]

export function deletionReferences(collection, target = {}) {
  const coreEventIds = values([target.sourceEventId])
  const sharedEventIds = values([
    collection === 'events' ? target.id : null,
    target.linkedEventId,
    collection === 'timeline' ? target.entityId : null
  ])
  return { coreEventIds, sharedEventIds }
}
