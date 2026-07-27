const TYPES = Object.freeze(['lightweight', 'themed', 'reality-assisted'])

export function createDatePlan(input = {}) {
  const createdAt = new Date(input.createdAt || Date.now())
  return {
    id: String(input.id || '').trim().slice(0, 120), title: String(input.title || '').trim().slice(0, 160),
    type: TYPES.includes(input.type) ? input.type : 'lightweight', status: 'invited',
    scheduledAt: input.scheduledAt || null, progress: 0, feedback: null,
    realityPermission: ['allowed', 'once', 'denied'].includes(input.realityPermission) ? input.realityPermission : 'denied',
    createdAt: Number.isFinite(createdAt.getTime()) ? createdAt.toISOString() : new Date().toISOString(),
    updatedAt: Number.isFinite(createdAt.getTime()) ? createdAt.toISOString() : new Date().toISOString(),
    sharedEventCreated: false, history: []
  }
}
