import { createDatePlan } from './date-plan.js'

const NEXT = Object.freeze({ negotiate: ['invited', 'negotiating'], plan: ['negotiating', 'planned'], prepare: ['planned', 'preparing'], start: ['preparing', 'active'], finish: ['active', 'feedback'], complete: ['feedback', 'completed'] })

export function reduceDatePlan(inputPlan, action = {}) {
  const plan = { ...createDatePlan(inputPlan), ...structuredClone(inputPlan), history: [...(inputPlan?.history || [])] }
  const type = String(action.type || '')
  const at = new Date(action.at || Date.now()).toISOString()
  let sharedEvent = null
  let relationshipEvent = null
  if (type === 'plan' && plan.type === 'reality-assisted' && !['allowed', 'once'].includes(plan.realityPermission)) throw new Error('Reality-assisted date requires permission')
  if (NEXT[type]) {
    const [from, to] = NEXT[type]
    if (plan.status !== from) throw new Error(`Invalid date transition: ${plan.status} -> ${type}`)
    plan.status = to
    if (type === 'complete' && !plan.sharedEventCreated) {
      plan.sharedEventCreated = true
      sharedEvent = { type: 'date', title: plan.title, summary: `共同完成了“${plan.title}”`, sourceDateId: plan.id, occurredAt: at, anniversaryCandidate: true, journalCandidate: true }
      relationshipEvent = { type: 'date.completed', source: 'rule', scope: 'global', timestamp: at, metadata: { dateId: plan.id, title: plan.title } }
    }
  } else if (type === 'decline') plan.status = 'declined'
  else if (type === 'reschedule') { plan.status = 'negotiating'; plan.scheduledAt = action.scheduledAt || null }
  else if (type === 'pause') plan.status = 'paused'
  else if (type === 'resume') plan.status = 'active'
  else if (type === 'cancel') plan.status = 'cancelled'
  else if (type === 'archive') plan.archived = true
  else throw new Error(`Unknown date action: ${type}`)
  plan.updatedAt = at
  plan.history.push({ type, at, status: plan.status })
  return { plan, sharedEvent, relationshipEvent }
}
